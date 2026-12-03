import {
  aiReportingHarnessConnectionPartialUpdate,
  aiReportingHarnessConnectionRetrieve,
  type PatchedHarnessConnectionRequest,
} from 'waldur-js-client';

/** The harness connection; the key itself is never returned, only whether
 * one is stored. */
export const fetchHarnessConnection = () =>
  aiReportingHarnessConnectionRetrieve().then((response) => response.data);

/** Omit `signing_private_key` to keep the stored key; send '' to clear it. */
export const updateHarnessConnection = (
  body: PatchedHarnessConnectionRequest,
) =>
  aiReportingHarnessConnectionPartialUpdate({ body }).then(
    (response) => response.data,
  );
