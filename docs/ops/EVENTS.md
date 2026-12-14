# Log events (task 137)

Every structured log line the app writes on purpose carries an `event` (dotted, `<domain>.<thing>.<past-tense verb>`) and a
`feature` (the feature folder, or `auth` / `http`). Filter in Logs Explorer with `jsonPayload.event="task.status.changed"`.

**Rule for fields:** what happened, never who or what content. Allowed: ids of internal records (`*_id`), enums,
counts, durations, booleans. Never names, emails, phone numbers, titles, descriptions, note text, file names, storage
paths, URLs, tokens, or user / person ids.

**On every line** (added by the logger, not by the call): `severity`, `message`, `release`, `environment`,
`request_id`; with Cloud Run's trace header, `logging.googleapis.com/trace`, `spanId` and `trace_sampled`; once the
workspace is known, `user_role` (`admin` | `auditor` | `worker` | `partner`). Errors also carry `@type` and
`serviceContext` for Error Reporting, with the stack in `message`.

Business events are logged once per action, after the change was saved (before a `redirect()`), and never for a
validation failure, a refusal or a change that changed nothing (except where noted).

## Errors and warnings

| event | severity | feature | where (file:function) | fields |
|---|---|---|---|---|
| http.error | ERROR | (none) | every zone's `instrumentation.ts`:`onRequestError` | route (pattern, never the URL), route_type, method, status |
| workspace.files.delete.failed | ERROR | workspaces | workspaces/workspace-files.ts | workspace_id, code |
| attachments.stale_cleanup.failed | ERROR | attachments | attachments/unfinished-uploads.ts | failed, total |
| attachments.stale_cleanup.skipped | WARNING | attachments | attachments/unfinished-uploads.ts | skipped |

`auth.public_origin.invalid` is a plain `console.warn` message (packages/auth/src/redirect.ts), not a field.

## Auth (`packages/auth/src/auth-events.ts`, a Better Auth plugin)

| event | feature | where | fields |
|---|---|---|---|
| auth.signup.succeeded / auth.signup.failed | auth | `/sign-up/email` | method (`email`); failed: status |
| auth.login.succeeded / auth.login.failed | auth | `/sign-in/email` | method; failed: status (e.g. 401 wrong password). Not checked: whether a request refused by the rate limiter or the lockout (task 090) logs one |
| auth.logout.succeeded / auth.logout.failed | auth | `/sign-out` | method; failed: status |

## Business events (`apps/dashboard/features/…`)

| event | feature | where (file:function) | fields |
|---|---|---|---|
| project.created | projects | projects/actions.ts:createProjectAction | project_id, stage |
| project.updated | projects | projects/actions.ts:updateProjectAction | project_id |
| project.lifecycle.changed | projects | projects/actions.ts:setProjectLifecycleAction | project_id, to_lifecycle (`active` \| `canceled`) |
| project.deleted | projects | projects/actions.ts:deleteProjectAction | project_id |
| project.copied | projects | projects/copy-project.ts:copyProjectAction | project_id (the new one), source_project_id |
| project.stage.changed | projects | projects/stage-actions.ts:changeStageAction | project_id, from_stage, to_stage |
| project.checklist.item.toggled | projects | projects/checklist-actions.ts:toggleChecklistItemAction | project_id, item (fixed checklist key), done |
| task.created | tasks | tasks/actions.ts:createTaskAction | task_id, project_id, priority, assigned, has_due_date |
| task.updated | tasks | tasks/actions.ts:updateTaskAction | task_id, project_id, assigned (absent when the form has no assignee) |
| task.status.changed | tasks | tasks/actions.ts:updateTaskStatusAction | task_id, project_id, from_status, to_status |
| task.deleted | tasks | tasks/actions.ts:deleteTaskAction, deleteTaskFromPageAction | task_id, project_id, via (`board` \| `task_page`) |
| crew.member.added | crews | crews/actions.ts:addCrewMemberAction | project_id |
| crew.member.removed | crews | crews/actions.ts:removeCrewMemberAction | project_id |
| customer.created | organizations | organizations/actions.ts:createCustomerAction | customer_id, workspace_id, status |
| customer.updated | organizations | organizations/actions.ts:updateCustomerAction | customer_id, workspace_id, status |
| customer.deleted | organizations | organizations/actions.ts:deleteCustomerAction | customer_id, workspace_id |
| customer.contact.created | organizations | organizations/contacts/actions.ts:addContactAction | customer_id, workspace_id |
| customer.contact.updated | organizations | organizations/contacts/actions.ts:updateContactAction | customer_id, workspace_id |
| customer.contact.deleted | organizations | organizations/contacts/actions.ts:removeContactAction | customer_id, workspace_id |
| customer.primary_contact.changed | organizations | organizations/contacts/actions.ts:makePrimaryContactAction | customer_id, workspace_id |
| customer.note.created | organizations | organizations/notes/actions.ts:addNoteAction | customer_id, workspace_id |
| customer.note.deleted | organizations | organizations/notes/actions.ts:deleteNoteAction | customer_id, workspace_id |
| site.created | sites | sites/actions.ts:createSiteAction | site_id, customer_id, workspace_id |
| site.updated | sites | sites/actions.ts:updateSiteAction | site_id, customer_id, workspace_id |
| site.deleted | sites | sites/actions.ts:deleteSiteAction | site_id, customer_id, workspace_id |
| site.contact.created | sites | sites/actions.ts:addSiteContactAction | site_id, customer_id, workspace_id |
| site.contact.updated | sites | sites/actions.ts:updateSiteContactAction | site_id, customer_id, workspace_id |
| site.contact.deleted | sites | sites/actions.ts:removeSiteContactAction | site_id, customer_id, workspace_id |
| visit.created | visits | visits/actions.ts:createVisitAction | visit_id, project_id, workspace_id, member_count |
| visit.updated | visits | visits/actions.ts:updateVisitAction | visit_id, project_id, workspace_id, member_count |
| visit.deleted | visits | visits/actions.ts:deleteVisitAction | visit_id, project_id, workspace_id |
| reading.created | readings | readings/actions.ts:createReadingAction | reading_id, visit_id, project_id, workspace_id, form_version_id |
| reading_form.created | reading-forms | reading-forms/actions.ts:createReadingFormAction | form_id, workspace_id |
| reading_form.field.added | reading-forms | reading-forms/actions.ts:addFieldAction | form_id, workspace_id, field_type, required |
| reading_form.field.removed | reading-forms | reading-forms/actions.ts:removeFieldAction | form_id, workspace_id |
| reading_form.published | reading-forms | reading-forms/actions.ts:publishFormAction | form_id, workspace_id, from_status, to_status |
| reading_form.archived | reading-forms | reading-forms/actions.ts:archiveFormAction | form_id, workspace_id, from_status, to_status |
| workspace.created | workspaces | workspaces/actions.ts:createWorkspaceAction | workspace_id |
| workspace.invite.created | workspaces | workspaces/actions.ts:createInviteAction | workspace_id, role |
| workspace.invite.revoked | workspaces | workspaces/actions.ts:revokeInviteAction | workspace_id |
| workspace.member.joined | workspaces | workspaces/actions.ts:joinWorkspaceAction | workspace_id, role |
| workspace.member.role.changed | workspaces | workspaces/actions.ts:changeRoleAction | workspace_id, from_role, to_role |
| workspace.member.removed | workspaces | workspaces/actions.ts:removeMemberAction | workspace_id, from_role, invites_revoked |
| workspace.member.left | workspaces | workspaces/actions.ts:leaveWorkspaceAction | workspace_id, from_role |
| workspace.renamed | workspaces | workspaces/settings-actions.ts:renameWorkspaceAction | workspace_id |
| workspace.deleted | workspaces | workspaces/settings-actions.ts:deleteWorkspaceAction | workspace_id |
| partner.created | partners | partners/actions.ts:createPartnerAction | partner_id, workspace_id |
| partner.customer.assigned | partners | partners/actions.ts:assignCustomerAction | partner_id, customer_id, workspace_id |
| partner.customer.unassigned | partners | partners/actions.ts:unassignCustomerAction | partner_id, customer_id, workspace_id |
| partner.deleted | partners | partners/actions.ts:deletePartnerAction | partner_id, workspace_id |
| attachment.upload.started | attachments | attachments/actions.ts:startUploadAction | attachment_id, project_id, workspace_id, kind, size_bytes (declared), on_visit |
| attachment.upload.finished | attachments | attachments/actions.ts:finishUploadAction | attachment_id, project_id, workspace_id, kind, size_bytes (stored) |
| attachment.deleted | attachments | attachments/actions.ts:deleteAttachmentAction | attachment_id, project_id, workspace_id |
| record.restored | deleted | deleted/actions.ts:restoreAction | kind, record_id |

`partner_id` is a partner company's record, not a person. Contacts are people, so their ids are left out: contact
events carry the customer's or site's ids only.

## Known gaps

- **Removals that remove nothing are still logged.** `task.deleted`, `crew.member.removed`,
  `customer.contact.deleted`, `site.contact.deleted` and `customer.note.deleted` don't check whether a row matched. A
  `.returning()` on the delete would fix it.
- **Some lines have no `user_role`.** Task and project writes check access with SQL `can_*` functions and never read
  the role (DECISIONS D9).
- **No events** for comments or exports: the app has neither (DISCOVERY).
