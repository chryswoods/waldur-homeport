import {
  aiReportingMessagesAsk,
  aiReportingMessagesList,
  type AskRequestRequest,
} from 'waldur-js-client';

/** Ask a question, in a session or a new one; answered asynchronously. */
export const askReportingQuestion = (body: AskRequestRequest) =>
  aiReportingMessagesAsk({ body }).then((response) => response.data);

/** One conversation's messages, oldest first. 300 is the paginator's
 * maximum page size. */
export const listReportingMessages = (session: string) =>
  aiReportingMessagesList({ query: { session, page_size: 300 } }).then(
    (response) => response.data ?? [],
  );
