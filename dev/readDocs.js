// The screens of dev/read.html — a studio's project and its task, as a client
// sees them (read-only). Plain data, so test/readOnly.test.js checks them too.

const stage = { source: 'static', options: [{ id: 'enquiry', name: 'Enquiry' }, { id: 'active', name: 'Active' }, { id: 'done', name: 'Done' }] }
const status = { source: 'static', options: [{ id: 'doing', name: 'Doing' }, { id: 'waiting_for_ok', name: 'Waiting for OK' }, { id: 'done', name: 'Done' }] }

export const projectEdit = {
  kind: 'xeplr-screen', version: 1, id: 'project_edit', name: 'Project', source: 'projects', units: 'fraction', aspect: 1.4, width: 900,
  nodes: [
    { id: 'name', type: 'text', x: 0.02, y: 0.02, w: 0.96, h: 0.07, z: 1, props: { name: 'name', label: 'Name', required: true } },
    { id: 'stage', type: 'dropdown', x: 0.02, y: 0.11, w: 0.46, h: 0.07, z: 1, props: { name: 'stage', label: 'Stage', data: stage } },
    { id: 'startedOn', type: 'date', x: 0.52, y: 0.11, w: 0.46, h: 0.07, z: 1, props: { name: 'startedOn', label: 'Started on' } },
    { id: 'siteAddress', type: 'textarea', x: 0.02, y: 0.2, w: 0.96, h: 0.1, z: 1, props: { name: 'siteAddress', label: 'Site address' } },
    { id: 'urgent', type: 'checkbox', x: 0.02, y: 0.32, w: 0.46, h: 0.05, z: 1, props: { name: 'urgent', label: 'Urgent' } },
    { id: 'notes', type: 'text', x: 0.52, y: 0.32, w: 0.46, h: 0.07, z: 1, props: { name: 'notes', label: 'Notes' } },
    { id: 'brief', type: 'file', x: 0.02, y: 0.41, w: 0.96, h: 0.1, z: 1, props: { name: 'brief', label: 'Brief' } },
    { id: 'acts', type: 'buttons', x: 0.02, y: 0.53, w: 0.96, h: 0.06, z: 1, props: { buttons: [{ id: 'addPhases', label: 'Add phases', action: 'addPhases' }] } },
    { id: 'tasks', type: 'list', x: 0.02, y: 0.61, w: 0.96, h: 0.7, z: 1, props: {
      title: 'Tasks', rowsFrom: 'projectTasks', actions: ['new'], rowOpen: true, editScreen: 'task_edit', newScreen: 'task_edit', openIn: 'side', pageSize: 10,
      columns: [{ field: 'name', label: 'Task' }, { field: 'status', label: 'Status' }] } }
  ]
}

export const taskEdit = {
  kind: 'xeplr-screen', version: 1, id: 'task_edit', name: 'Task', source: 'tasks', units: 'fraction', aspect: 1.6, width: 600,
  nodes: [
    { id: 'name', type: 'text', x: 0.02, y: 0.02, w: 0.96, h: 0.1, z: 1, props: { name: 'name', label: 'Name' } },
    { id: 'status', type: 'dropdown', x: 0.02, y: 0.14, w: 0.96, h: 0.1, z: 1, props: { name: 'status', label: 'Status', data: status } },
    { id: 'acts', type: 'buttons', x: 0.02, y: 0.26, w: 0.96, h: 0.08, z: 1, props: { buttons: [{ id: 'sendForOk', label: 'Send for OK', action: 'sendForOk' }] } },
    { id: 'discussion', type: 'feed', x: 0.02, y: 0.36, w: 0.96, h: 1.1, z: 1, props: {
      title: 'Discussion', entriesFrom: 'taskFeed',
      compose: { screen: 'task_comment_edit', linkField: 'taskId', textField: 'body' },
      entryButtons: [{ id: 'approve', label: 'Approve', action: 'answer', variant: 'primary' }] } }
  ]
}

export const commentEdit = { kind: 'xeplr-screen', version: 1, id: 'task_comment_edit', name: 'Comment', source: 'task_comments', units: 'fraction', aspect: 0.3, width: 600, nodes: [
  { id: 'body', type: 'text', x: 0.02, y: 0.02, w: 0.96, h: 0.2, z: 1, props: { name: 'body', label: 'Comment' } }
] }
