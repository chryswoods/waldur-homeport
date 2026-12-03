import { aiReportingMessagesUsageStatsRetrieve } from 'waldur-js-client';

/** Usage over the trailing `days`, by day and by user. */
export const getUsageStats = (days: number) =>
  aiReportingMessagesUsageStatsRetrieve({ query: { days } }).then(
    (response) => response.data,
  );
