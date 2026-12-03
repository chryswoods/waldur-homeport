import { aiReportingFilesDestroy } from 'waldur-js-client';

export const deleteReportingFile = (uuid: string) =>
  aiReportingFilesDestroy({ path: { uuid } });
