import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  CallResourceTemplate,
  Proposal,
  proposalProposalsResourcesDestroy,
  proposalProposalsResourcesPartialUpdate,
  proposalProposalsResourcesSet,
  RequestedResource,
} from 'waldur-js-client';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { Call } from '@/proposals/types';
import { invalidateProposalCanSubmit } from '@/proposals/useProposalCanSubmit';
import { isReviewBearingStep } from '@/proposals/workflow/constants';
import { useNotify } from '@/store/notify';
import { useUser } from '@/workspace/hooks';

/** What the applicant asks for of each template's bounded options, by template uuid. */
export type TemplateAmounts = Record<string, Record<string, number>>;

/** The backend's refusal of a request's attributes, as it comes. */
export const attributesRefusal = (error: unknown): string | undefined => {
  const refusal = getErrorBody(error)?.attributes;
  if (!refusal) return undefined;
  const flatten = (value: unknown): string[] =>
    typeof value === 'string'
      ? [value]
      : Array.isArray(value)
        ? value.flatMap(flatten)
        : value && typeof value === 'object'
          ? Object.values(value).flatMap(flatten)
          : [];
  return flatten(refusal).join(' ') || undefined;
};

/** Whether the request asks for other amounts than these. */
const amountsDiffer = (
  resource: RequestedResource,
  amounts: Record<string, number> | undefined,
) =>
  Object.entries(amounts ?? {}).some(
    ([name, value]) => Number(resource.attributes?.[name]) !== value,
  );

/** Requests kept, whose amounts the applicant has changed. */
export const changedTemplateRequests = (
  selectedTemplates: CallResourceTemplate[],
  initialResources: RequestedResource[],
  amounts: TemplateAmounts,
) =>
  (selectedTemplates ?? []).flatMap((template) => {
    const resource = initialResources.find(
      (req) => req.call_resource_template === template.url,
    );
    return resource && amountsDiffer(resource, amounts[template.uuid])
      ? [{ template, resource }]
      : [];
  });

export const useSubmitProposalResourcesFromTemplates = (
  proposal: Proposal,
  selectedTemplates: CallResourceTemplate[],
  initialResources: RequestedResource[],
  showMessages = true,
) => {
  const queryClient = useQueryClient();

  const { showErrorResponse, showSuccess } = useNotify();

  const newSelections = useMemo(() => {
    if (!selectedTemplates?.length) return [];
    return selectedTemplates.filter((template) => {
      return !initialResources.some(
        (req) => req.call_resource_template === template.url,
      );
    });
  }, [selectedTemplates, initialResources]);

  const removedSelections = useMemo(() => {
    if (!initialResources?.length) return [];
    return initialResources.filter((req) => {
      return !selectedTemplates.some(
        (template) => template.url === req.call_resource_template,
      );
    });
  }, [selectedTemplates, initialResources]);

  const { mutateAsync: saveSelections, isPending } = useMutation({
    mutationFn: async (
      amounts: TemplateAmounts = {},
    ): Promise<Record<string, string>> => {
      const changedSelections = changedTemplateRequests(
        selectedTemplates,
        initialResources,
        amounts,
      );
      // Refusals of what was asked for, by template uuid: shown beside the
      // amount rather than as a notification.
      const refusals: Record<string, string> = {};
      const call = queryClient.getQueryData<Call>([
        'publicCall',
        proposal.call_uuid,
      ]);

      if (!call?.resource_templates?.length) return refusals;

      try {
        // The backend starts from the template's attributes, with each bounded
        // option at its default, and lays what is sent over them.
        const addPromises = newSelections.map((template) =>
          proposalProposalsResourcesSet({
            path: { uuid: proposal.uuid },
            body: {
              call_resource_template_uuid: template.uuid,
              ...(amounts[template.uuid]
                ? { attributes: amounts[template.uuid] }
                : {}),
            },
          }).catch((error) => {
            throw { error, template };
          }),
        );
        // A change replaces the attributes, so it carries the ones kept.
        const changePromises = changedSelections.map(({ template, resource }) =>
          proposalProposalsResourcesPartialUpdate({
            path: { uuid: proposal.uuid, obj_uuid: resource.uuid },
            body: {
              attributes: {
                ...(resource.attributes ?? {}),
                ...amounts[template.uuid],
              },
            },
          }).catch((error) => {
            throw { error, template };
          }),
        );
        const removePromises = removedSelections.map((resource) => {
          return proposalProposalsResourcesDestroy({
            path: { uuid: proposal.uuid, obj_uuid: resource.uuid },
          });
        });
        let success;
        let error;
        const sendRequests = async (promises) => {
          await Promise.allSettled(promises).then((results) => {
            results.forEach((res) => {
              if (res.status === 'rejected') {
                const failure = res.reason;
                const template = failure?.template;
                const refusal = template
                  ? attributesRefusal(failure.error)
                  : undefined;
                if (refusal) {
                  refusals[template.uuid] = refusal;
                } else {
                  error = template ? failure.error : failure;
                }
              } else if (res.status === 'fulfilled') {
                success = true;
              }
            });
          });
        };
        await sendRequests(removePromises);
        await sendRequests([...addPromises, ...changePromises]);
        if (showMessages) {
          if (success) {
            showSuccess(translate('Resource requests has been updated.'));
          }
          if (error) {
            showErrorResponse(error, translate('Something went wrong'));
          }
        }
        // Refresh table
        queryClient.invalidateQueries({
          queryKey: ['table', 'ProposalResourcesList'],
        });
        // Refresh the proposal's resource list so the Resource requests step's
        // completion (resources_init) updates without a page reload.
        queryClient.invalidateQueries({
          queryKey: ['proposalResources', proposal.uuid],
        });
        // Here rather than where the list reloads: that also fires on mount,
        // refetching the whole proposal for a verdict the page already has.
        invalidateProposalCanSubmit(queryClient, proposal.uuid);
      } catch (error) {
        if (showMessages)
          showErrorResponse(error, translate('Something went wrong'));
      }
      return refusals;
    },
  });

  return {
    save: saveSelections,
    newCount: newSelections?.length ?? 0,
    removedCount: removedSelections?.length ?? 0,
    isPending,
  };
};

export const CreateManualAssignmentDialog = lazyComponent(() =>
  import('@/proposals/assignments/CreateManualAssignmentDialog').then(
    (module) => ({ default: module.CreateManualAssignmentDialog }),
  ),
);

// Shared so the row-action and detail-view "Create review" affordances stay
// in lockstep on eligibility (state window + reviewer-management permission).
export const useCanCreateReview = (proposal: Proposal): boolean => {
  const user = useUser();
  // A proposal on a workflow offers this only while it sits on a step the
  // reviewers own. It used to be offered at every step, so a manager could be
  // invited to assign expert reviewers during the eligibility check — before
  // there was anything to review. A proposal with no active step (a call
  // running no workflow at all) keeps the unconditional affordance, or reviews
  // would be unreachable for it.
  const stepAllows =
    !proposal.workflow_step || isReviewBearingStep(proposal.workflow_step);
  return (
    stepAllows &&
    ['submitted', 'in_review'].includes(proposal.state) &&
    hasPermission(user, {
      permission: PermissionEnum.MANAGE_PROPOSAL_REVIEW,
      scopeId: proposal.call_uuid,
      callOrganizerId: proposal.call_managing_organisation_uuid,
    })
  );
};
