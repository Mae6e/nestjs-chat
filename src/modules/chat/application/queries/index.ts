import { GetUserConversationListHandler } from './get-user-conversation-list/get-user-conversation-list.handler';
import { GetUserConversationIdsHandler } from './get-user-conversation-ids/get-user-conversation-ids.handler';
import { GetUserConversationHandler } from './get-user-conversation/get-user-conversation.handler';
import { GetUserConversationMessageListHandler } from './get-user-conversation-message-list/get-user-conversation-message-list.handler';
import { GetBlockedUsersIdsHandler } from './get-blocked-users-ids/get-blocked-users-ids.handler';
import { GetBlockStatusHandler } from './get-block-status/get-block-status.handler';
import { GetGroupMembersHandler } from './get-group-members/get-group-members.handler';
import { GetGroupJoinRequestsHandler } from './get-group-join-requests/get-group-join-requests.handler';
import { GetUserGroupConversationListHandler } from './get-user-group-conversation-list/get-user-group-conversation-list.handler';
import { GetDirectMessageUserIdsHandler } from './get-direct-message-user-ids/get-direct-message-user-ids.handler';
import { HasUnreadMessagesHandler } from './has-unread-messages/has-unread-messages.handler';
import { GetUnreadCountHandler } from './get-unread-count/get-unread-count.handler';
import { GetIntegrationReportListHandler } from './get-integration-report-list/get-integration-report-list.handler';
import { GetIntegrationReportMessagesHandler } from './get-integration-report-messages/get-integration-report-messages.handler';
import { SearchIntegrationMessagesHandler } from './search-integration-messages/search-integration-messages.handler';
import { GetIntegrationConversationMessagesHandler } from './get-integration-conversation-messages/get-integration-conversation-messages.handler';
import { GetIntegrationConversationListHandler } from './get-integration-conversation-list/get-integration-conversation-list.handler';

export const QueryHandlers = [
  GetUserConversationListHandler,
  GetUserGroupConversationListHandler,
  GetUserConversationIdsHandler,
  GetDirectMessageUserIdsHandler,
  GetUserConversationHandler,
  GetUserConversationMessageListHandler,
  GetBlockStatusHandler,
  GetBlockedUsersIdsHandler,
  GetGroupMembersHandler,
  GetGroupJoinRequestsHandler,
  HasUnreadMessagesHandler,
  GetUnreadCountHandler,
  GetIntegrationReportListHandler,
  GetIntegrationReportMessagesHandler,
  SearchIntegrationMessagesHandler,
  GetIntegrationConversationMessagesHandler,
  GetIntegrationConversationListHandler,
];
