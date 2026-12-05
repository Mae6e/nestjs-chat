# Chatterbox

Scalable real-time messaging platform built with NestJS, implementing strict Domain-Driven Design (DDD), Clean Architecture, and Hexagonal Architecture (Ports and Adapters).

---

## Table of Contents

- [Overview](#overview)
- [Architecture & Design Principles](#architecture--design-principles)
  - [Architectural Layers](#architectural-layers)
  - [Bounded Contexts](#bounded-contexts)
  - [Hexagonal Integration (Ports & Adapters)](#hexagonal-integration-ports--adapters)
  - [CQRS & Event-Driven Workflows](#cqrs--event-driven-workflows)
  - [Multi-Device Real-Time Sync](#multi-device-real-time-sync)
- [Tech Stack](#tech-stack)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
  - [1. Clone Repository](#1-clone-repository)
  - [2. Install Dependencies](#2-install-dependencies)
  - [3. Environment Configuration](#3-environment-configuration)
  - [4. Generate RSA Authentication Keys](#4-generate-rsa-authentication-keys)
  - [5. Run Database Migrations](#5-run-database-migrations)
- [Running the Application](#running-the-application)
  - [Using Docker Compose (Recommended)](#using-docker-compose-recommended)
  - [Running Locally](#running-locally)
- [API Reference](#api-reference)
  - [REST Endpoints](#rest-endpoints)
  - [Swagger Documentation](#swagger-documentation)
- [WebSocket Protocol](#websocket-protocol)
  - [Connection & Handshake](#connection--handshake)
  - [Client-to-Server Events](#client-to-server-events)
  - [Server-to-Client Events](#server-to-client-events)
- [Database & Migrations](#database--migrations)
- [Testing](#testing)
- [Project Structure](#project-structure)
- [Environment Variables](#environment-variables)
- [Roadmap](#roadmap)
- [License](#license)

---

## Overview

Chatterbox is a backend messaging service engineered to demonstrate modern enterprise software patterns in NestJS. It models a production-ready real-time communication system featuring multi-instance WebSocket horizontal scaling, RSA-based asymmetric JWT authentication with replay detection, CQRS with compensating transactional sagas, and strict domain isolation across bounded contexts.

---

## Architecture & Design Principles

```mermaid
flowchart TD
    subgraph Presentation ["Presentation Layer (Transports)"]
        HTTP["HTTP Controllers\n(REST / Swagger)"]
        WS["Socket.IO Gateway\n(/chat namespace)"]
    end

    subgraph Application ["Application Layer (CQRS & Coordination)"]
        CB["Command Bus\n(Mutations)"]
        QB["Query Bus\n(Reads)"]
        Sagas["CQRS Sagas\n(Compensating Rollbacks)"]
        Ports["Port Interfaces\n(Repositories & Integrations)"]
    end

    subgraph Domain ["Domain Layer (Framework-Agnostic Core)"]
        Entities["Entities & Aggregates\n(Message, Conversation, RefreshToken)"]
        DomainEvents["Domain Events\n(MessageCreated, UserBlocked)"]
        DomainExceptions["Domain Exceptions\n(Business Rule Invariants)"]
    end

    subgraph Infrastructure ["Infrastructure Layer (External Concerns)"]
        TypeORM["TypeORM Repositories\n(PostgreSQL Schemas: auth, user, chat)"]
        RedisAdapt["Socket.IO Redis Adapter\n(Multi-Node Realtime Scaling)"]
        PinoLogger["Pino Logger\n(Structured JSON)"]
        Adapters["Integration Adapters\n(Cross-Context Port Impls)"]
    end

    Presentation --> Application
    Application --> Domain
    Infrastructure --> Ports
    Adapters --> Application
    Infrastructure -.-> Domain
```

### Architectural Layers

Dependencies strictly point inward toward the core domain:

1. **Domain Layer**: Completely isolated from external libraries and `@nestjs/*`. Contains rich business entities, aggregate roots, value objects, domain events, and domain exceptions.
2. **Application Layer**: Contains CQRS Command and Query handlers, Saga orchestrators, event listeners, and outbound interface definitions (Ports).
3. **Infrastructure Layer**: Implements technical concerns such as PostgreSQL persistence (TypeORM), Redis pub/sub adapters, Pino logging, and concrete cross-module adapters.
4. **Presentation Layer**: Exposes transport interfaces (HTTP REST controllers, Socket.IO WebSockets), DTO validation, and transport-level guards.

### Bounded Contexts

The application is modularized by business capability rather than technical layers:

- **`auth`**: Manages credential verification, RSA key signing/verification, refresh token rotation, replay detection, and session invalidation.
- **`user`**: Handles user identity, profiles, and user-to-user blocking relationships.
- **`chat`**: Manages direct conversations, message creation, read tracking, unread counters, and real-time delivery.

### Hexagonal Integration (Ports & Adapters)

Modules never directly import internal services, database entities, or repositories from another module. All inter-context operations pass through explicitly defined interfaces (Ports) and adapters:

- `src/modules/chat` invokes `UserIntegrationPort` to verify users and block status. The concrete `UserIntegrationAdapter` fulfills this contract via CQRS queries (`GetUserByIdQuery`, `GetBlockStatusQuery`).
- `src/modules/auth` delegates user creation and password validation through `UserIntegrationPort`.

### CQRS & Event-Driven Workflows

Commands (write operations) and Queries (read operations) are separated via `@nestjs/cqrs`. State modifications trigger Domain Events:

- `MessageCreatedDomainEvent`: Broadcasts outgoing messages to connected WebSocket clients via Redis pub/sub.
- `SignupFailedEvent`: Handled by `AuthSaga` to execute compensating transactions (`DeleteUserCommand`) ensuring cross-context data integrity.

### Multi-Device Real-Time Sync

WebSocket connections are authenticated into per-user rooms (`user-<userId>`). Outgoing messages, new conversation creations, and read receipts are broadcast to both the recipient and the sender's user room, enabling real-time synchronization across multiple devices and open browser tabs.

Group chats additionally use conversation rooms (`conversation-<id>`). A user's sockets join the rooms of all their active groups on connection, and are added/removed when they are approved, added, removed, or leave. Group messages and read receipts are broadcast to the conversation room, while membership changes are also sent to the affected user's personal room so they arrive even if the room join/leave has not been applied yet by the Redis adapter.

---

## Tech Stack

- **Runtime**: Node.js 20+ / 24 LTS
- **Framework**: [NestJS 11](https://nestjs.com/)
- **Language**: TypeScript (ES2022 target)
- **Package Manager**: [Yarn v4 (Berry)](https://yarnpkg.com/)
- **Database**: [PostgreSQL 15+](https://www.postgresql.org/) with multi-schema architecture (`auth`, `user`, `chat`)
- **ORM & Migrations**: [TypeORM](https://typeorm.io/)
- **Caching & WebSocket Scaling**: [Redis 7+](https://redis.io/) via `ioredis` and `@socket.io/redis-adapter`
- **Real-Time Transport**: [Socket.IO 4](https://socket.io/)
- **Authentication**: Asymmetric RS256 JWTs (RSA 2048-bit keys) with refresh token rotation
- **Logging**: [Pino](https://github.com/pinojs/pino) via `nestjs-pino`
- **Testing**: Jest, Supertest, and [Testcontainers](https://testcontainers.com/) (ephemeral PostgreSQL containers for E2E tests)
- **Validation**: `class-validator`, `class-transformer`, and `zod`

---

## Features

- **Real-Time Direct Messaging**: 1-on-1 conversations with low-latency delivery over Socket.IO.
- **Multi-Instance Horizontal Scaling**: Redis-backed Socket.IO adapter distributes WebSocket events across container replicas.
- **Multi-Device & Multi-Tab Sync**: Per-user room routing ensures a user's sent messages and read receipts mirror instantly across all active sessions.
- **Read Receipts & Unread Counters**: Message viewing updates `last_seen_message_id` and recalculates unread counts per conversation member.
- **User Blocking with Real-Time Shielding**: Blocked users cannot initiate conversations or exchange messages; block state changes broadcast immediately to update client interfaces.
- **Asymmetric JWT Authentication**: RSA 2048-bit key pairs sign access tokens (short-lived) and refresh tokens (long-lived).
- **Token Rotation & Replay Protection**: Refreshing tokens issues a new pair while invalidating the old token; token reuse detection immediately revokes compromised sessions.
- **Compensating Transactions (Sagas)**: Cross-module failures trigger automated compensation commands.
- **Multi-Schema Database Migrations**: Segregated PostgreSQL schemas maintain boundary hygiene at the storage layer.
- **Containerized E2E Testing**: E2E test suites run against real, isolated PostgreSQL containers via Testcontainers.

---

## Prerequisites

- [Node.js](https://nodejs.org/) (v20.x or v22.x LTS recommended)
- [Yarn](https://yarnpkg.com/) (v4 Berry, enabled via `corepack enable`)
- [OpenSSL](https://www.openssl.org/) (for generating RSA key pairs)
- [Docker](https://www.docker.com/) and [Docker Compose](https://docs.docker.com/compose/) (for containerized setup and E2E tests)

> Note: This project strictly uses Yarn for package management. Do not use npm, pnpm, or bun.

---

## Getting Started

### 1. Clone Repository

```bash
git clone https://github.com/mahdi-vajdi/nestjs-chat.git
cd nestjs-chat
```

### 2. Install Dependencies

Enable Corepack to ensure Yarn Berry v4 is active, then install dependencies:

```bash
corepack enable
yarn install
```

### 3. Environment Configuration

Copy the example environment configuration:

```bash
cp .env.example .env
```

Review `.env` and adjust database credentials or ports if necessary.

### 4. Generate RSA Authentication Keys

The application uses RS256 (asymmetric RSA 2048-bit) keys for JWT signing and verification. Generate them using the Makefile:

```bash
make generate_keys
```

This creates the `keys/` directory containing:

- `keys/access_private.key`
- `keys/access_public.key`
- `keys/refresh_private.key`
- `keys/refresh_public.key`

_Manual OpenSSL alternative:_

```bash
mkdir -p keys
openssl genpkey -algorithm RSA -out keys/access_private.key -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in keys/access_private.key -out keys/access_public.key
openssl genpkey -algorithm RSA -out keys/refresh_private.key -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in keys/refresh_private.key -out keys/refresh_public.key
```

### 5. Run Database Migrations

Ensure your PostgreSQL instance is running and execute:

```bash
yarn migration:run
```

---

## Running the Application

### Using Docker Compose (Recommended)

Docker Compose provisions the application, PostgreSQL, and Redis:

```bash
# Build and start services in the background
docker compose up --build -d

# Run database migrations inside the application container
docker compose exec chatterbox yarn migration:run
```

View logs:

```bash
docker compose logs -f chatterbox
```

Stop services:

```bash
docker compose down
```

### Running Locally

Ensure local PostgreSQL and Redis servers are running, then start the application:

```bash
# Development mode with hot-reload
yarn start:dev

# Production build and run
yarn build
yarn start:prod

# Debug mode
yarn start:debug
```

The application starts on `http://localhost:3000` (or the configured `PORT`).

---

## API Reference

### REST Endpoints

All HTTP endpoints are prefixed and documented via OpenAPI:

| Method   | Endpoint                                                                                             | Description                                                                                                                                                                                                                                                                                                                                                                                 | Auth Required |
| -------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `POST`   | `/v1/auth/signup`                                                                                    | Register a new user account and obtain initial tokens                                                                                                                                                                                                                                                                                                                                       | No            |
| `POST`   | `/v1/auth/signin`                                                                                    | Authenticate using email/username and password                                                                                                                                                                                                                                                                                                                                              | No            |
| `POST`   | `/v1/auth/refresh`                                                                                   | Rotate refresh token and obtain a new token pair                                                                                                                                                                                                                                                                                                                                            | No            |
| `POST`   | `/v1/auth/logout`                                                                                    | Revoke refresh token (single device or all devices)                                                                                                                                                                                                                                                                                                                                         | Bearer JWT    |
| `POST`   | `/user/block`                                                                                        | Block target user by ID                                                                                                                                                                                                                                                                                                                                                                     | Bearer JWT    |
| `DELETE` | `/user/block/:targetUserId`                                                                          | Unblock a previously blocked user                                                                                                                                                                                                                                                                                                                                                           | Bearer JWT    |
| `GET`    | `/v1/chat/friends?isDmEnabled=true`                                                                  | Returns the current user's friends from the platform (independent of the chat conversation tables). Optional `isDmEnabled=true\|false` filters friends by whether they accept direct messages; each item contains `id`, `username`, `avatarIndex`, `avatar`, and `isDmEnabled`.                                                                                                             | Bearer JWT    |
| `GET`    | `/v1/chat/group?page=1&pageSize=15&search=team`                                                      | Paginated list of all group conversations. Optional `search` filters by group title (case-insensitive). Returns `memberCount`, `createdByMe` (whether the current user created the group), and `status` (the current user's membership: `ACTIVE`, `PENDING`, `REJECTED`, or `null` when not a member); omits `identifier`, `lastMessage`, `notSeenCount`, `description`, and `type`         | Bearer JWT    |
| `GET`    | `/v1/chat/group/mine?page=1&pageSize=15&search=team`                                                 | Paginated list of groups where the current user is an active or pending member. Supports the same `search` filter as `GET /v1/chat/group` and returns the group `description`, the current user's membership `status` and `role`, plus `notSeenCount`; omits `type`.                                                                                                                        | Bearer JWT    |
| `POST`   | `/v1/chat/group`                                                                                     | Create a group (`multipart/form-data`: `title` required, max 50 chars; `picture` file optional; `content` optional first message). Only the current user is added, as `ADMIN`                                                                                                                                                                                                               | Bearer JWT    |
| `PATCH`  | `/v1/chat/group/:conversationId`                                                                     | **(admin)** Update a group (`multipart/form-data`: `title` max 50 chars and/or `picture` file). If no picture is sent, the current picture is removed. Emits `conversation.group.updated` to active members                                                                                                                                                                                 | Bearer JWT    |
| `POST`   | `/v1/chat/report/direct-message`                                                                     | Report the other user in a direct conversation. Body: `conversationId` (UUID) and `description` (required, max 500 chars). The target user is derived from the conversation; only one pending report per user/conversation pair is allowed                                                                                                                                                  | Bearer JWT    |
| `GET`    | `/v1/chat/unread`                                                                                    | Returns `{ hasUnread: boolean }` indicating whether the current user has at least one unread message in any active direct or group conversation. Uses an `EXISTS` query, so it is cheap to poll for badges/notifications                                                                                                                                                                    | Bearer JWT    |
| `GET`    | `/v1/chat/integration/reports?page=1&pageSize=25&status=PENDING`                                     | **(service integration)** Paginated direct-conversation report queue. Status can be `PENDING`, `REVIEWED`, `RESOLVED`, or `REJECTED`, and defaults to `PENDING`                                                                                                                                                                                                                             | Service JWT   |
| `GET`    | `/v1/chat/integration/reports/:reportId/messages?page=1&pageSize=25`                                 | **(service integration)** Paginated message history for the conversation attached to a report, newest first                                                                                                                                                                                                                                                                                 | Service JWT   |
| `GET`    | `/v1/chat/integration/conversations?page=1&pageSize=25`                                              | **(service integration)** Paginated direct conversations ordered by latest message activity, newest first. Each item has the same shape as a message-search hit (`id`, `conversationId`, `senderId`, `snippet`, `createdAt`), where `id` is the latest message ID. Only conversations with at least one non-deleted message are returned.                                                   | Service JWT   |
| `GET`    | `/v1/chat/integration/messages/search?search=invoice&page=1&pageSize=25`                             | **(service integration)** Paginated direct-message search; group conversations are excluded. `search` is required and must be at least 2 characters; matching is case-insensitive via PostgreSQL `ILIKE`, backed by a `pg_trgm` GIN index (most effective for terms of 3 or more characters). Each hit includes the message `id`, `conversationId`, `senderId`, `snippet`, and `createdAt`. | Service JWT   |
| `GET`    | `/v1/chat/integration/conversations/:conversationId/messages?anchorMessageId=...&page=1&pageSize=25` | **(service integration)** Paginated conversation message history, newest first. When `anchorMessageId` is supplied, the page containing that message is returned and `meta.anchorMessageId` identifies the message to highlight; the anchor takes precedence over `page`.                                                                                                                   | Service JWT   |

Group `picture` values are returned as public URLs such as `/uploads/group-pictures/<file-name>`. The database stores only the uploaded file name; legacy rows containing a full public path are still returned and cleaned up correctly.

Report integration endpoints require a signed service token with the
`nestjs-chat-integration` audience, `tokenUse: "service"` (or
`token_use: "service"`), and the `chat.reports.read` scope. The conversation
list, message search, and conversation-message endpoints require the
`chat.messages.read` scope instead. The client service identity belongs in
`sub`; no human role authorizes these routes.

The scope is carried by the JWT itself. `.env` only configures verification via
`AUTH_INTEGRATION_TOKEN_ISSUER`, `AUTH_INTEGRATION_TOKEN_AUDIENCE`, and
`AUTH_INTEGRATION_PUBLIC_KEY_PATH`; no environment variable can add a scope to
an already-issued token. A token accepted by these endpoints contains:

```json
{
  "sub": "my-service",
  "tokenUse": "service",
  "iss": "nestjs-chat",
  "aud": "nestjs-chat-integration",
  "scopes": ["chat.messages.read"]
}
```

`scope` may be used instead of `scopes` as a space-separated string, for example
`"scope": "chat.messages.read"`. Add `chat.reports.read` to the same list to call
the report endpoints. The token must be signed with the private key matching the
configured public key. If the scope is missing, the API returns `403` with code
`CHAT_INTEGRATION_SCOPE_REQUIRED`; add the scope where the token is issued.

Pagination defaults to 25 records and is capped at 100. The report-message
endpoint is keyed by `reportId`, not an arbitrary conversation ID, so it can only
browse a conversation that has a report. The conversation list and message
search are limited to direct conversations. Search hits can be opened at the
matching message with the conversation-message endpoint's `anchorMessageId`
parameter.

### HTTP Response Format

Successful HTTP responses use a common `{ succeed, data, message }` envelope, where `succeed` is always `true`:

```json
{
  "succeed": true,
  "data": {
    "id": "0199c0f4-...",
    "title": "Team"
  },
  "message": "Group created successfully"
}
```

Paginated responses add `meta` alongside the items:

```json
{
  "succeed": true,
  "data": [],
  "meta": {
    "page": 1,
    "pageSize": 15,
    "total": 0,
    "totalPages": 0,
    "hasNext": false,
    "hasPrevious": false
  },
  "message": "Groups retrieved successfully"
}
```

Error responses use `succeed: false` and `data: null`, and keep the HTTP status code and message:

```json
{
  "succeed": false,
  "data": null,
  "statusCode": 409,
  "message": "User is already blocked",
  "code": "Conflict"
}
```

### Swagger Documentation

Interactive Swagger documentation is available at:

```
http://localhost:3000/swagger
```

---

## WebSocket Protocol

The real-time messaging gateway operates under the `/chat` namespace.

### Connection & Handshake

Clients must supply an access token during the handshake, either via headers or auth options:

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000/chat', {
  extraHeaders: {
    Authorization: `Bearer ${accessToken}`,
  },
  // Alternatively:
  // auth: { token: `Bearer ${accessToken}` },
});

socket.on('ready', () => {
  console.log('Connected and authorized');
});

socket.on('error.client', (err) => {
  console.error('Connection error:', err);
});
```

### Client-to-Server Events

Clients emit the following events to interact with the chat service:

| Event                              | Payload                                                                        | Description                                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `conversation.create`              | `{ targetUserId: string, content: string }`                                    | Creates a direct conversation and dispatches the first message.                                                                                                                  |
| `conversation.list`                | `{ page?: number, pageSize?: number, filter?: string, targetUserId?: string }` | Fetches paginated conversations (direct and group) with last message and unread count. `filter` matches group titles or user names/usernames (case-insensitive).                 |
| `conversation.message.send`        | `{ conversationId: string, text: string }`                                     | Sends a text message to a direct or group conversation.                                                                                                                          |
| `conversation.message.list`        | `{ conversationId: string, page?: number, pageSize?: number }`                 | Retrieves paginated message history for a conversation.                                                                                                                          |
| `conversation.message.markSeen`    | `{ conversationId: string, messageId: string }`                                | Updates user's read receipt up to the specified message.                                                                                                                         |
| `conversation.unread.has`          | None                                                                           | Returns `{ hasUnread: boolean }`: whether the user has at least one unread message in any active conversation. Cheap `EXISTS` query, suitable for badge polling.                 |
| `conversation.group.join`          | `{ conversationId: string }`                                                   | Requests to join a group. Admins are notified; the requester stays `PENDING` and always joins as a `USER` once approved. Use `conversation.group.member.role` to grant `ADMIN`.  |
| `conversation.group.members`       | `{ conversationId: string }`                                                   | Lists the active members and their roles (any member).                                                                                                                           |
| `conversation.group.leave`         | `{ conversationId: string }`                                                   | Leaves a group. If the last admin leaves, the oldest active member (by `createdAt`) is promoted to `ADMIN`. If the last active member leaves, the group conversation is deleted. |
| `conversation.group.join.requests` | `{ conversationId: string, page?: number, pageSize?: number }`                 | **(admin)** Lists pending join requests.                                                                                                                                         |
| `conversation.group.join.approve`  | `{ conversationId: string, userId: string }`                                   | **(admin)** Approves a pending join request.                                                                                                                                     |
| `conversation.group.join.reject`   | `{ conversationId: string, userId: string }`                                   | **(admin)** Rejects a pending join request.                                                                                                                                      |
| `conversation.group.member.add`    | `{ conversationId: string, userIds: string[] }`                                | **(admin)** Adds one or more members directly as active `USER`s.                                                                                                                 |
| `conversation.group.member.remove` | `{ conversationId: string, userId: string }`                                   | **(admin)** Removes another member from the group. Admins cannot remove themselves (use `conversation.group.leave`) and the `OWNER` cannot be removed.                           |
| `conversation.group.member.role`   | `{ conversationId: string, userId: string, role: "USER" \| "ADMIN" }`          | **(admin)** Promotes/demotes a member. The last admin cannot be demoted.                                                                                                         |

> **One group per user:** a user can be an active member of only one group at a time. Creating a group, being added directly, or having a join request approved fails with `CHAT_USER_ALREADY_IN_GROUP` when the user already belongs to another group. Approving a request or adding a member directly also soft-deletes that user's other pending join requests.

### Server-to-Client Events

Clients receive the following broadcast and direct events:

| Event                                    | Payload Summary                                         | Description                                                             |
| ---------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------- |
| `ready`                                  | None                                                    | Emitted to connecting socket upon successful authorization.             |
| `conversation.created`                   | Conversation metadata, last message, sender details     | Emitted to both sender and recipient user rooms.                        |
| `conversation.message.sent`              | Message ID, content, timestamp, sender info             | Emitted to recipient and sender user rooms for sync.                    |
| `conversation.message.seen`              | `{ conversationId: string, messageId: string }`         | Emitted to all conversation participants when messages are read.        |
| `conversation.group.join.requested`      | `{ conversationId, userId, requestedAt }`               | Emitted to group admins when a user requests to join.                   |
| `conversation.group.join.approved`       | `{ conversationId, userId }`                            | Emitted to the requester and active members once a request is approved. |
| `conversation.group.join.rejected`       | `{ conversationId, userId }`                            | Emitted to the requester when a request is rejected.                    |
| `conversation.group.member.added`        | `{ conversationId, userIds }`                           | Emitted to all active members when members are added.                   |
| `conversation.group.member.removed`      | `{ conversationId, userId }`                            | Emitted when a member is removed.                                       |
| `conversation.group.member.role.changed` | `{ conversationId, userId, role }`                      | Emitted to active members when a role changes.                          |
| `conversation.group.updated`             | `{ conversationId, title, picture, updatedBy }`         | Emitted to active members when group info changes.                      |
| `conversation.group.left`                | `{ conversationId, userId }`                            | Emitted when a member leaves the group.                                 |
| `user.blocked`                           | `{ blockerId: string, blockedId: string }`              | Emitted to both parties when a block relation is created.               |
| `user.unblocked`                         | `{ blockerId: string, blockedId: string }`              | Emitted to both parties when a block relation is removed.               |
| `error.client`                           | `{ statusCode: number, message: string, code: string }` | Emitted when the initial socket authorization fails.                    |
| `error.server`                           | `{ statusCode: number, message: string, code: string }` | Emitted when an exception occurs during request processing.             |

---

## Database & Migrations

Database operations are partitioned across three PostgreSQL schemas:

- `auth`: Stores refresh tokens (`auth.refresh_tokens`).
- `user`: Stores user records (`user.users`) and block entries (`user.user_blocks`).
- `chat`: Stores conversations (`chat.conversations`), members (`chat.conversation_members`), and messages (`chat.messages`, `chat.deleted_messages`).

### Migration Commands

```bash
# Run all pending migrations across all modules
yarn migration:run

# Revert the last applied migration
yarn migration:revert

# Generate migrations for specific bounded contexts
yarn migration:generate:auth
yarn migration:generate:user
yarn migration:generate:chat
```

### Message Search Indexes

The `AddMessageSearchIndexes` migration enables PostgreSQL's `pg_trgm`
extension and creates a partial GIN index on `chat.messages.text`
(`messages_text_trgm_idx`, `gin_trgm_ops`) for non-deleted messages. Message
search uses `ILIKE` with an escaped pattern and accepts terms of at least 2
characters; the trigram index is most effective for terms of 3 or more
characters. The migration also adds a partial
`(conversation_id, created_at DESC, id DESC)` index for anchored conversation
pagination. The database user running migrations needs permission to create the
extension; alternatively a DBA can run `CREATE EXTENSION pg_trgm;` once before
the migration.

### Timestamps & Timezones

Chat date columns (`created_at`, `updated_at`, `deleted_at` in `chat.conversations`,
`chat.conversation_members`, `chat.messages`, `chat.deleted_messages`, and
`chat.user_blocks`) use PostgreSQL `timestamp with time zone` (`timestamptz`).
PostgreSQL stores them as UTC instants, so correctness no longer depends on the
Node process timezone.

> **Note:** `created_by`, `updated_by`, and `deleted_by` are actor IDs
> (`character(24)`), not dates.

The `AddTimestamptzToChatDates` migration performs a one-time backfill. Legacy
rows mixed two sources: values written by the application had millisecond
precision and were stored in the API's local timezone, while database-generated
values (`CURRENT_TIMESTAMP`) had microsecond precision and were stored in UTC.
The migration detects this by precision.

If the machine running the migration is not in the API's historical timezone,
set `LEGACY_LOCAL_TIMEZONE` (for example `LEGACY_LOCAL_TIMEZONE=Asia/Tehran`)
before running `yarn migration:run`. Otherwise it falls back to the machine
timezone, then to `UTC`.

---

## Testing

The test suite covers unit tests, integration tests, and full E2E tests:

```bash
# Run all unit and integration tests
yarn test

# Run tests in watch mode
yarn test:watch

# Generate code coverage report
yarn test:cov

# Run End-to-End (E2E) tests with Testcontainers
yarn test:e2e
```

> **Note on E2E Tests**: End-to-end tests use Testcontainers to automatically start an isolated PostgreSQL container (`postgres:15-alpine`). Ensure Docker is running locally before executing `yarn test:e2e`.

---

## Project Structure

```
nestjs-chat/
├── src/
│   ├── app.config.ts                     # Root application configuration
│   ├── app.module.ts                     # Root module registering bounded contexts
│   ├── main.ts                           # Application bootstrap and pipeline setup
│   │
│   ├── common/                           # Shared cross-cutting components
│   │   ├── decorators/                   # Parameter decorators (@CurrentUserId)
│   │   ├── domain/                       # Base AggregateRoot and Entity primitives
│   │   ├── exceptions/                   # Base DomainException and HTTP status mapping
│   │   ├── http/                         # Global HTTP exception filters
│   │   ├── pagination/                   # Offset pagination utilities and DTOs
│   │   └── websocket/                    # Base WebSocket gateways, auth guards, filters
│   │
│   ├── infrastructure/                   # Global technical infrastructure
│   │   ├── database/                     # PostgreSQL TypeORM provider and data sources
│   │   ├── http/                         # HTTP server port configuration
│   │   ├── logger/                       # Pino logger module and configuration
│   │   ├── redis/                        # Redis client provider
│   │   └── websocket/                    # Socket.IO Redis adapter configuration
│   │
│   └── modules/                          # Bounded contexts (DDD)
│       ├── auth/                         # Authentication & token lifecycle
│       │   ├── application/              # CQRS commands, queries, sagas, ports
│       │   ├── domain/                   # Pure entities (RefreshToken), exceptions
│       │   ├── infrastructure/           # Adapters, TypeORM repositories, migrations
│       │   └── presentation/             # HTTP controller, guards, DTOs
│       │
│       ├── chat/                         # Direct messaging & conversation management
│       │   ├── application/              # Commands, queries, integration ports
│       │   ├── contracts/                # Cross-module domain events
│       │   ├── domain/                   # Aggregates (Message, Conversation), events
│       │   ├── infrastructure/           # Adapters, TypeORM repositories, migrations
│       │   └── presentation/             # Socket.IO gateway, WS event handlers, DTOs
│       │
│       └── user/                         # User accounts & relationship blocking
│           ├── application/              # Commands, queries, integration ports
│           ├── contracts/                # Cross-module domain events
│           ├── domain/                   # User aggregate, block models, exceptions
│           ├── infrastructure/           # Adapters, TypeORM repositories, migrations
│           └── presentation/             # HTTP controller, guards, DTOs
│
├── test/                                 # End-to-end test suites (Testcontainers)
├── docker-compose.yaml                   # Multi-container orchestration (App, Postgres, Redis)
├── Dockerfile                            # Multi-stage production container build
├── Makefile                              # RSA key management automation
└── package.json                          # Scripts and project dependencies
```

---

## Environment Variables

Configure the following variables in `.env`:

| Variable                           | Type    | Default                                | Description                                                                    |
| ---------------------------------- | ------- | -------------------------------------- | ------------------------------------------------------------------------------ |
| `NODE_ENV`                         | String  | `development`                          | Runtime environment (`development`, `production`, `test`)                      |
| `DEBUG_MODE`                       | Boolean | `true`                                 | Enables detailed internal logging                                              |
| `PORT`                             | Number  | `3000`                                 | HTTP port for REST API and Swagger                                             |
| `POSTGRES_HOST`                    | String  | `localhost`                            | PostgreSQL server hostname                                                     |
| `POSTGRES_PORT`                    | Number  | `5432`                                 | PostgreSQL server port                                                         |
| `POSTGRES_USERNAME`                | String  | `postgres`                             | PostgreSQL username                                                            |
| `POSTGRES_PASSWORD`                | String  | `postgres`                             | PostgreSQL password                                                            |
| `POSTGRES_DATABASE`                | String  | `chatterbox`                           | PostgreSQL database name                                                       |
| `POSTGRES_SCHEMA`                  | String  | `public`                               | Default fallback schema                                                        |
| `POSTGRES_LOG`                     | Boolean | `true`                                 | Enables TypeORM SQL query logging                                              |
| `POSTGRES_SLOW_QUERY_LIMIT`        | Number  | `1000`                                 | Query execution threshold (ms) for slow query warnings                         |
| `POSTGRES_SSL`                     | Boolean | `false`                                | Enables SSL for database connections                                           |
| `POSTGRES_APPLICATION_NAME`        | String  | `nestjs-chat`                          | Client identifier registered in PostgreSQL connections                         |
| `POSTGRES_POOL_SIZE`               | Number  | `10`                                   | Maximum database connection pool size                                          |
| `REDIS_HOST`                       | String  | `localhost`                            | Redis server hostname                                                          |
| `REDIS_PORT`                       | Number  | `6379`                                 | Redis server port                                                              |
| `REDIS_USERNAME`                   | String  | `""`                                   | Redis authentication username (if required)                                    |
| `REDIS_PASSWORD`                   | String  | `""`                                   | Redis authentication password (if required)                                    |
| `WEBSOCKET_PORT`                   | Number  | `3000`                                 | WebSocket server port (co-located with HTTP by default)                        |
| `UPLOAD_DIR`                       | String  | `uploads`                              | Folder (relative to the process cwd) where uploaded group pictures are stored  |
| `UPLOAD_PUBLIC_PREFIX`             | String  | `/uploads`                             | HTTP path prefix used to serve uploaded files                                  |
| `UPLOAD_MAX_FILE_SIZE`             | Number  | `5242880`                              | Maximum upload size in bytes (5 MB)                                            |
| `LOG_USE_FILE`                     | Boolean | `false`                                | Enables logging to disk                                                        |
| `LOG_FILE`                         | String  | `logs/app.log`                         | Output path for log files when `LOG_USE_FILE=true`                             |
| `LOG_LEVEL`                        | String  | `debug`                                | Pino log level (`trace`, `debug`, `info`, `warn`, `error`)                     |
| `AUTH_ACCESS_PUBLIC_KEY_PATH`      | String  | `keys/access_public.key`               | Path to RS256 public key for access tokens                                     |
| `AUTH_INTEGRATION_PUBLIC_KEY_PATH` | String  | value of `AUTH_ACCESS_PUBLIC_KEY_PATH` | Optional path to the RS256 public key used only for service integration tokens |
| `AUTH_INTEGRATION_TOKEN_ISSUER`    | String  | `nestjs-chat`                          | Expected issuer for service integration tokens                                 |
| `AUTH_INTEGRATION_TOKEN_AUDIENCE`  | String  | `nestjs-chat-integration`              | Expected audience for service integration tokens                               |
| `AUTH_ACCESS_PRIVATE_KEY_PATH`     | String  | `keys/access_private.key`              | Path to RS256 private key for access tokens                                    |
| `AUTH_REFRESH_PUBLIC_KEY_PATH`     | String  | `keys/refresh_public.key`              | Path to RS256 public key for refresh tokens                                    |
| `AUTH_REFRESH_PRIVATE_KEY_PATH`    | String  | `keys/refresh_private.key`             | Path to RS256 private key for refresh tokens                                   |

---

## Roadmap

Upcoming features and architectural enhancements are tracked in [ROADMAP.md](./ROADMAP.md), including:

- Group messaging with member roles (`ADMIN`, `USER`)
- Message editing and message deletion ("delete for me" / "delete for everyone")
- Delivery states (`SENT` -> `DELIVERED` -> `READ`)
- Cursor-based message pagination and offline delta synchronization
- Ephemeral typing indicators and online presence tracking via Redis
- Push notifications (FCM / APNs / Web Push)
- S3-compatible media attachments (images, audio, video, documents)

---

## License

This project is licensed under the [MIT License](./LICENSE).
