import { WarningCircleIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { ProposalCanSubmitResponse } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { Panel } from '@/core/Panel';
import { FloatingSubmitButton } from '@/form/FloatingSubmitButton';
import { SidebarProps } from '@/form/SidebarProps';
import { TosNotification } from '@/form/TosNotification';
import { translate } from '@/i18n';
import { ProposalCostTotal } from '@/proposals/ProposalCostTotal';
import { FormSteps } from '@/wizard';

import { DeleteDraftButton } from './DeleteDraftButton';

interface CompletionPageSidebarProps extends SidebarProps {
  saveAsDraft(): void;
  isSaving?: boolean;
  /** Whether the form holds edits that Save as draft has not sent yet. */
  hasUnsavedChanges?: boolean;
  editable?: boolean;
  /** Every requested resource, for the summary. */
  resourceRows?: any[];
  /** The call's fixed duration, for the summary's project length. */
  fixedDurationDays?: number | null;
  /**
   * What the backend says about submitting, and why not when it refuses.
   * The steps below only know whether a section was filled in; this covers
   * the rules the submit action itself enforces — a missing requested amount,
   * a missing purchase order — which otherwise surface as a rejected request
   * after the applicant has already pressed the button.
   */
  canSubmit?: ProposalCanSubmitResponse;
  /** Whether the viewer may submit the proposal. A proposal administrator
   * edits it but leaves submitting to a proposal manager. */
  canSubmitProposal?: boolean;
  /** Who may submit it instead, on a call with one manager per proposal. */
  managerName?: string;
  /** The proposal, for deleting the draft. */
  proposalUuid?: string;
  /** Labels of the call's extra forms still to answer, when it has any. */
  missingForms?: string[];
  /** Whether the call asks for extra forms at all. */
  hasForms?: boolean;
  /** A field holds a value its validator refuses (a title, summary or
   * description over its limit). handleSubmit would only mark the fields and
   * stop; the button says so instead. As upstream's (#591). */
  hasValidationErrors?: boolean;
}

export const ProposalSidebar = (props: CompletionPageSidebarProps) => {
  // Check which required steps are incomplete based on completedSteps
  const incompleteRequiredSteps = useMemo(() => {
    return props.steps.filter(
      (step, index) => step.required && !props.completedSteps?.[index],
    );
  }, [props.steps, props.completedSteps]);

  const hasIncompleteSteps = incompleteRequiredSteps.length > 0;
  const hasMissingForms = Boolean(props.missingForms?.length);
  const serverRefusal =
    props.canSubmit && props.canSubmit.can_submit === false
      ? props.canSubmit.error
      : null;

  const submitErrors = useMemo(() => {
    const reasons: string[] = [];
    if (hasIncompleteSteps) {
      reasons.push(
        translate('Complete all required sections to proceed: {sections}', {
          sections: incompleteRequiredSteps
            .map((step) => step.label)
            .join(', '),
        }),
      );
    }
    if (hasMissingForms) {
      reasons.push(
        translate('Fill in these forms before submitting: {forms}', {
          forms: props.missingForms.join(', '),
        }),
      );
    }
    if (props.hasValidationErrors) {
      reasons.push(
        translate('Shorten the fields that are over their character limit.'),
      );
    }
    if (serverRefusal) {
      reasons.push(serverRefusal);
    }
    return reasons.length ? reasons : undefined;
  }, [
    props.hasValidationErrors,
    hasIncompleteSteps,
    incompleteRequiredSteps,
    hasMissingForms,
    props.missingForms,
    serverRefusal,
  ]);

  return (
    <>
      <Panel title={translate('Progress')} cardBordered className="mb-5">
        <FormSteps
          key={`steps-${props.steps.length}`}
          steps={props.steps}
          completedSteps={props.completedSteps}
          errors={{}}
          showRequiredErrors
        />
      </Panel>
      {/* In view wherever the applicant has scrolled to. Renders nothing when
          there is nothing to total. */}
      <ProposalCostTotal
        rows={props.resourceRows || []}
        fixedDurationDays={props.fixedDurationDays}
        panel
      />
      {props.editable && (
        <>
          {props.canSubmitProposal === false ? (
            <p className="text-muted mb-0" data-testid="submit-by-manager">
              {props.managerName
                ? translate(
                    'Only the proposal manager, {name}, can submit this proposal.',
                    { name: props.managerName },
                  )
                : translate('Only a proposal manager can submit the proposal.')}
            </p>
          ) : (
            <FloatingSubmitButton
              submitting={props.submitting}
              label={translate('Submit')}
              variant="primary"
              disabled={
                props.isSaving ||
                hasIncompleteSteps ||
                hasMissingForms ||
                props.hasValidationErrors ||
                Boolean(serverRefusal)
              }
              errors={submitErrors}
            />
          )}

          <BaseButton
            onClick={props.saveAsDraft}
            label={translate('Save as draft')}
            variant="secondary"
            className="w-100 mt-2"
            disabled={props.submitting || !props.hasUnsavedChanges}
            disabledReason={
              props.submitting
                ? translate('Saving draft...')
                : translate('No unsaved changes')
            }
            pending={props.isSaving}
            size="lg"
          />
          {props.hasUnsavedChanges && !props.isSaving && (
            <p className="d-flex align-items-center justify-content-center gap-1 text-warning fs-6 mt-2 mb-0">
              <WarningCircleIcon size={16} weight="bold" />
              {translate('You have unsaved changes')}
            </p>
          )}
          {props.canSubmitProposal !== false && props.proposalUuid && (
            <DeleteDraftButton
              proposalUuid={props.proposalUuid}
              hasForms={props.hasForms}
              disabled={props.submitting || props.isSaving}
            />
          )}
          <TosNotification />
        </>
      )}
    </>
  );
};
