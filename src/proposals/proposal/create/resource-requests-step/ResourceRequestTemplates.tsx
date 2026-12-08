import { CheckCircleIcon, CubeIcon, QuestionIcon } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FORM_ERROR } from 'final-form';
import { isEqual } from 'lodash-es';
import { FC, useEffect, useMemo } from 'react';
import { Col, Row } from 'react-bootstrap';
import { Field as FormField, Form } from 'react-final-form';
import { useDispatch, useSelector } from 'react-redux';
import {
  CallResourceTemplate,
  Proposal,
  proposalProposalsResourcesList,
  PublicCall,
  RequestedResource,
} from 'waldur-js-client';

import { AlertItem, Tooltip, BaseButton } from 'waldur-ui';
import { Badge } from 'waldur-ui';

import { SHORT_STALE_TIME } from '@/core/constants';
import { BaseNumberField } from '@/form/NumberField';
import { translate } from '@/i18n';
import {
  findQuantityComponent,
  formatComponentQuantity,
  getComponentLabel,
} from '@/marketplace/common/componentQuantity';
import {
  amountError,
  describeBound,
  fixedValue,
  formatAmount,
  isFixed,
  NumericOption,
  numericOptions,
  OptionBound,
  readOptionBounds,
} from '@/proposals/optionBounds';
import { FieldReviewComments } from '@/proposals/proposal/create-review/FieldReviewComments';
import { ProposalCostTotal } from '@/proposals/ProposalCostTotal';
import { PurchaseOrderCell } from '@/proposals/PurchaseOrderCell';
import { getRequestedResourceCost } from '@/proposals/requestedResourceCost';
import { RequestedResourceCostLabel } from '@/proposals/RequestedResourceCostLabel';
import { ProposalReview } from '@/proposals/types';
import { Field } from '@/resource/summary';
import { selectAllRows } from '@/table/actions';
import { createClientPaginatedFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import { getTableState } from '@/table/selectors';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  changedTemplateRequests,
  TemplateAmounts,
  useSubmitProposalResourcesFromTemplates,
} from '../utils';

interface ResourceRequestTemplatesProps {
  call: PublicCall;
  proposal: Proposal;
  reviews?: ProposalReview[];
  // Parent form's `form.change`, used to keep `resources_init` (the step's
  // completion gate) in sync with the saved resource requests.
  change?: (field: string, value: any) => void;
}

const ExpandableRow = ({ row }: { row: CallResourceTemplate }) => {
  const keyValues = Object.entries(row.limits || {});
  return (
    <ExpandableContainer hasMultiSelect className="fluid">
      {/* Off the table: the plan is a property of the template rather than
          something to compare rows by, and the column it held was pushing the
          cost and the purchase order behind a sideways scroll. */}
      <Row className="fs-6 mb-4">
        <Col sm={6}>
          <Field
            label={translate('Plan')}
            value={renderFieldOrDash(row.requested_offering_plan?.name)}
            labelCol={5}
            valueCol={7}
          />
        </Col>
      </Row>
      {!keyValues.length ? (
        <span>{translate('This resource request has no attributes.')}</span>
      ) : (
        <div className="card card-table card-bordered">
          <div className="card-body">
            <table className="table align-middle">
              <thead>
                <tr className="align-middle">
                  <th style={{ width: '50%' }}>{translate('Component')}</th>
                  <th style={{ width: '50%' }}>
                    {translate('Requested amount')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {keyValues.map(([key, value], index) => (
                  // Limits are keyed by component type: name each one as the
                  // offering does, and state the unit its amount is counted in.
                  <tr key={index}>
                    <td>
                      {getComponentLabel(
                        key,
                        row.requested_offering_components,
                      )}
                    </td>
                    <td>
                      {formatComponentQuantity(
                        value,
                        findQuantityComponent(
                          row.requested_offering_components,
                          key,
                        ),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </ExpandableContainer>
  );
};

/**
 * What this table is, given the step card above already names it.
 *
 * Repeating "Resource requests" here put the same heading on screen twice; the
 * badge is the part that says something the card header does not.
 */
const TableTitle = () => (
  <Badge
    variant="info"
    size="lg"
    leftIcon={<CubeIcon weight="bold" />}
    rightIcon={
      <Tooltip
        label={translate(
          'This call uses predefined resource templates. You can only select from the available templates below. Custom resource configurations are not allowed.',
        )}
        autoWidth
        contentClassName="mw-350px"
      >
        <QuestionIcon weight="bold" size={16} className="w-100" />
      </Tooltip>
    }
    shape="pill"
    tone="outline"
  >
    {translate('Template based')}
  </Badge>
);

/**
 * A template read as the request it would become.
 *
 * Lets the estimate reuse the same pricing the saved requests are shown with,
 * so a template and the request made from it cannot quote different figures.
 */
const templateAsRequest = (template: CallResourceTemplate) => ({
  requested_offering: {
    offering_type: template.requested_offering_type,
    components: template.requested_offering_components,
    plan_details: template.requested_offering_plan,
  },
  limits: template.limits,
});

const TABLE_ID = 'ProposalResourceTemplatesList';

/** A template's bounded options, each with its bound. */
type BoundedOptions = { option: NumericOption; bound: OptionBound }[];

/** The form key a template's amounts sit under: never a bare number. */
const amountsKey = (template: CallResourceTemplate) => `t_${template.uuid}`;

interface AmountValues {
  amounts?: Record<string, Record<string, number | string>>;
}

/** The entered amounts as the request's attributes, by template uuid. */
export const amountsFromForm = (
  values: AmountValues,
  templates: CallResourceTemplate[],
): TemplateAmounts => {
  const amounts: TemplateAmounts = {};
  for (const template of templates) {
    const entered = values.amounts?.[amountsKey(template)] ?? {};
    const numbers = Object.fromEntries(
      Object.entries(entered)
        .filter(([, value]) => value !== '' && value !== undefined)
        .map(([name, value]) => [name, Number(value)])
        .filter(([, value]) => Number.isFinite(value)),
    );
    if (Object.keys(numbers).length) amounts[template.uuid] = numbers;
  }
  return amounts;
};

/**
 * What the applicant asks for of one bounded option: the template's fixed
 * amount, read-only; otherwise the default, within the bounds, once the
 * template is picked.
 */
export const TemplateAmount: FC<{
  template: CallResourceTemplate;
  option: NumericOption;
  bound: OptionBound;
  selected: boolean;
}> = ({ template, option, bound, selected }) => {
  if (isFixed(bound)) {
    return (
      <span data-testid="template-amount-fixed">
        {translate('Fixed: {amount}', {
          amount: formatAmount(fixedValue(bound), option.unit),
        })}
      </span>
    );
  }
  if (!selected) {
    return <span>{describeBound(bound, option.unit)}</span>;
  }
  const low = Math.max(bound.min ?? -Infinity, option.min ?? -Infinity);
  const high = Math.min(bound.max ?? Infinity, option.max ?? Infinity);
  return (
    <FormField
      name={`amounts.${amountsKey(template)}.${option.name}`}
      validate={(value) => amountError(value, option, bound)}
    >
      {({ input, meta }) => (
        <div className="min-w-150px">
          <BaseNumberField
            {...input}
            id={`${amountsKey(template)}-${option.name}`}
            aria-label={translate('{option} for {template}', {
              option: option.label,
              template: template.name,
            })}
            min={Number.isFinite(low) ? low : undefined}
            max={Number.isFinite(high) ? high : undefined}
            step={option.integer ? 1 : 'any'}
            unit={option.unit ?? undefined}
            isInvalid={Boolean(meta.error || meta.submitError)}
          />
          {meta.error || meta.submitError ? (
            <div className="text-danger fs-7 mt-1" role="alert">
              {meta.error || meta.submitError}
            </div>
          ) : (
            <div className="text-muted fs-7 mt-1">
              {describeBound(bound, option.unit)}
            </div>
          )}
        </div>
      )}
    </FormField>
  );
};

export const ResourceRequestTemplates: FC<ResourceRequestTemplatesProps> = ({
  call,
  proposal,
  reviews,
  change,
}) => {
  const dispatch = useDispatch();

  // Fetch existing resources for this proposal
  const { data } = useQuery({
    queryKey: ['proposalResources', proposal.uuid],
    queryFn: () =>
      proposalProposalsResourcesList({ path: { uuid: proposal.uuid } }).then(
        (r) => r.data,
      ),
    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
  });
  const initialResources = useMemo(() => data ?? [], [data]);
  const queryClient = useQueryClient();

  // Keep the parent form's `resources_init` — which gates this step's completion
  // — aligned with the saved resource requests. Templates mode never wrote this
  // field, so the step relied on a transient mount of the table component and
  // went stale after saving (the checkbox only ticked after a full page reload).
  // Syncing here updates it as soon as the query resolves or refetches, e.g.
  // after Save invalidates ['proposalResources', proposal.uuid].
  useEffect(() => {
    if (change && data) {
      change('resources_init', data);
    }
    // The summary panel reads every request through a query of its own. This
    // list is the only thing that reloads on a template-based call, so it is
    // the only place that knows the summary has fallen behind.
    queryClient.invalidateQueries({
      queryKey: ['ProposalResourcesSummary', proposal.uuid],
    });
  }, [data, change, queryClient, proposal.uuid]);

  const tableProps = useTable({
    table: TABLE_ID,
    fetchData: createClientPaginatedFetcher(call.resource_templates),
  });

  // Get selected rows from table state
  const tableState = useSelector(getTableState(TABLE_ID));
  const selectedRows: CallResourceTemplate[] = tableState?.selectedRows || [];

  // Initialize selection with existing resources when data loads
  useEffect(() => {
    if (
      initialResources.length > 0 &&
      call.resource_templates?.length > 0 &&
      tableState?.selectedRows?.length === 0
    ) {
      // Find templates that match existing resources
      const initialSelection = call.resource_templates.filter((template) =>
        initialResources.some(
          (resource: RequestedResource) =>
            resource.call_resource_template === template.url,
        ),
      );
      if (initialSelection.length > 0) {
        dispatch(selectAllRows(TABLE_ID, initialSelection));
      }
    }
  }, [initialResources, call.resource_templates, dispatch]);

  // The purchase order lives on the saved request, not on the template it was
  // made from, so each row reads it through the request it produced.
  //
  // Not every request in a template-based call was made from a template — one
  // attached straight from the offering page carries no template link — so a
  // request that names no template is matched on the call entry it was made
  // against instead, and only where that entry has a single template to be
  // confused with.
  const requestByTemplate = useMemo(() => {
    const templates = call.resource_templates || [];
    const templatesPerOffering = new Map<string, number>();
    for (const template of templates) {
      const key = template.requested_offering_uuid;
      templatesPerOffering.set(key, (templatesPerOffering.get(key) || 0) + 1);
    }
    const map = new Map<string, RequestedResource>();
    for (const resource of initialResources as RequestedResource[]) {
      if (resource.call_resource_template) {
        map.set(resource.call_resource_template, resource);
        continue;
      }
      const offeringUuid = (resource.requested_offering as any)?.uuid;
      if (templatesPerOffering.get(offeringUuid) !== 1) {
        continue;
      }
      const template = templates.find(
        (item) => item.requested_offering_uuid === offeringUuid,
      );
      if (template && !map.has(template.url)) {
        map.set(template.url, resource);
      }
    }
    return map;
  }, [initialResources, call.resource_templates]);

  // Only worth a column where a purchase order is part of the deal: elsewhere
  // it would be a column of dashes.
  const showPurchaseOrder = useMemo(
    () =>
      [...requestByTemplate.values()].some(
        (resource: any) =>
          resource.purchase_order_required || resource.has_purchase_order,
      ),
    [requestByTemplate],
  );

  // Each template's bounded options, read against its offering's options.
  const boundedOptions = useMemo(() => {
    const map = new Map<string, BoundedOptions>();
    for (const template of call.resource_templates || []) {
      const bounds = readOptionBounds(template.option_bounds);
      if (!Object.keys(bounds).length) continue;
      const offering = call.offerings?.find(
        (item) => item.uuid === template.requested_offering_uuid,
      );
      const options = numericOptions(offering?.options);
      map.set(
        template.uuid,
        Object.entries(bounds).map(([name, bound]) => ({
          option: options.find((item) => item.name === name) ?? {
            name,
            label: name,
            unit: null,
            integer: false,
          },
          bound,
        })),
      );
    }
    return map;
  }, [call.resource_templates, call.offerings]);

  // What each template asks for: the saved request's amount, else the
  // template's default.
  const initialAmounts = useMemo<AmountValues>(() => {
    const amounts: AmountValues['amounts'] = {};
    for (const template of call.resource_templates || []) {
      const bounded = boundedOptions.get(template.uuid);
      if (!bounded) continue;
      const saved = (initialResources as RequestedResource[]).find(
        (resource) => resource.call_resource_template === template.url,
      );
      const values: Record<string, number | string> = {};
      for (const { option, bound } of bounded) {
        const value = saved?.attributes?.[option.name] ?? bound.default;
        if (typeof value === 'number' || typeof value === 'string') {
          values[option.name] = value;
        }
      }
      amounts[amountsKey(template)] = values;
    }
    return { amounts };
  }, [call.resource_templates, boundedOptions, initialResources]);

  const {
    save: saveSelections,
    newCount,
    removedCount,
    isPending,
  } = useSubmitProposalResourcesFromTemplates(
    proposal,
    selectedRows,
    initialResources as RequestedResource[],
  );
  const templates = call.resource_templates || [];

  // The backend's refusal of what a template asks for, shown beside its
  // first amount as it comes.
  const submit = async (values: AmountValues) => {
    const refusals = await saveSelections(amountsFromForm(values, templates));
    if (!refusals || !Object.keys(refusals).length) return undefined;
    const amounts = {};
    const elsewhere: string[] = [];
    for (const [uuid, refusal] of Object.entries(refusals)) {
      const first = boundedOptions
        .get(uuid)
        ?.find(({ bound }) => !isFixed(bound));
      if (first) {
        amounts[`t_${uuid}`] = { [first.option.name]: refusal };
      } else {
        elsewhere.push(refusal);
      }
    }
    return {
      amounts,
      ...(elsewhere.length ? { [FORM_ERROR]: elsewhere.join(' ') } : {}),
    };
  };

  const isSelected = (template: CallResourceTemplate) =>
    selectedRows.some((row) => row.url === template.url);

  return (
    <Form<AmountValues>
      onSubmit={submit}
      initialValues={initialAmounts}
      // Compared by value: a fresh but equal object must not reset amounts
      // the applicant has typed.
      initialValuesEqual={isEqual}
      subscription={{ invalid: true, submitError: true, values: true }}
      render={({ handleSubmit, invalid, submitError, values }) => {
        const changedCount = changedTemplateRequests(
          selectedRows,
          initialResources as RequestedResource[],
          amountsFromForm(values, templates),
        ).length;
        return (
          <>
            {/* A refusal with no input to sit beside: a template whose
              amounts are all fixed. */}
            {submitError ? (
              <AlertItem
                variant="error"
                className="mb-4"
                title={submitError}
                data-testid="template-amount-error"
              />
            ) : null}
            <Table<CallResourceTemplate>
              {...tableProps}
              // Render all templates: the header select-all checkbox replaces the
              // selection with the visible rows, so paginating would silently drop
              // pre-selected templates on other pages and delete their resource
              // requests on save.
              rows={call.resource_templates || []}
              hasPagination={false}
              enableMultiSelect
              columns={[
                {
                  title: translate('Template name'),
                  render: ({ row }) => <>{row.name}</>,
                },
                {
                  title: translate('Offering'),
                  render: ({ row }) => <>{row.requested_offering_name}</>,
                },
                // No count of preconfigured attributes: the expanded row lists the
                // attributes themselves, and the column it cost was pushing the cost
                // and the purchase order off the right edge of the table.
                {
                  // Estimated, not billed: priced here from the template's own amounts
                  // and the plan's price list, the same way a saved request is.
                  title: translate('Estimated cost'),
                  render: ({ row }) => (
                    <RequestedResourceCostLabel
                      cost={getRequestedResourceCost(templateAsRequest(row))}
                      stacked
                    />
                  ),
                },
                ...(boundedOptions.size
                  ? [
                      {
                        title: translate('Amount requested'),
                        render: ({ row }) => {
                          const bounded = boundedOptions.get(row.uuid);
                          return bounded ? (
                            <div className="d-flex flex-column gap-2">
                              {bounded.map(({ option, bound }) => (
                                <TemplateAmount
                                  key={option.name}
                                  template={row}
                                  option={option}
                                  bound={bound}
                                  selected={isSelected(row)}
                                />
                              ))}
                            </div>
                          ) : (
                            <>{DASH_ESCAPE_CODE}</>
                          );
                        },
                      },
                    ]
                  : []),
                ...(showPurchaseOrder
                  ? [
                      {
                        title: translate('Purchase order'),
                        render: ({ row }) => {
                          const request = requestByTemplate.get(row.url);
                          return request ? (
                            <PurchaseOrderCell row={request as any} />
                          ) : (
                            <>{DASH_ESCAPE_CODE}</>
                          );
                        },
                      },
                    ]
                  : []),
              ]}
              title={<TableTitle />}
              cardBordered={false}
              bodyClassName="px-0"
              headerClassName="mx-0"
              verboseName={translate('Resources')}
              emptyMessage={translate(
                'No resource templates available in the current call.',
              )}
              minHeight="auto"
              hideRefresh
              tableActions={
                <BaseButton
                  onClick={handleSubmit}
                  label={translate('Save')}
                  iconNode={<CheckCircleIcon weight="bold" />}
                  disabled={
                    (!newCount && !removedCount && !changedCount) || invalid
                  }
                  disabledReason={
                    invalid
                      ? translate('Correct the amounts requested first')
                      : translate('No changes to save')
                  }
                  pending={isPending}
                  className="min-w-125px"
                  variant="tertiary"
                  size="lg"
                />
              }
              expandableRow={ExpandableRow}
              footer={
                <>
                  {/* What the proposal would cost is what is selected, not what the
              call offers — an unselected template is not being asked for. */}
                  <ProposalCostTotal
                    rows={selectedRows.map(templateAsRequest)}
                  />
                  <FieldReviewComments
                    reviews={reviews}
                    fieldName="comment_resource_requests"
                    space={0}
                    className="mt-5"
                  />
                </>
              }
            />
          </>
        );
      }}
    />
  );
};
