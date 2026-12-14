/* ProMan · Ansichten und Zugriff
   Welche Ansichten sichtbar sind, bestimmen nur noch die Benutzerrechte (acViewAllowed).
   Die früheren Ansicht-Modi (Basic/Medium/Pro) sind entfernt – es gilt immer der volle Umfang. */
function viewAllowed(v) { return acViewAllowed(v); }
function defaultView() { return 'today'; }
/* Nicht erlaubte Ansicht → erste erlaubte (Benutzerrechte) */
function resolveAllowedView(v) {
    if (viewAllowed(v)) return v;
    if ((v === 'planner' || v === 'timeline') && viewAllowed('schedule')) return 'schedule';
    if (v === 'milestones' && viewAllowed('checklists')) return 'checklists';
    if (viewAllowed(defaultView())) return defaultView();
    const order = ['today', 'kanban', 'stacks', 'list', 'schedule', 'timeline', 'notes', 'checklists', 'milestones', 'stakeholder', 'buckets', 'dependencies', 'time'];
    return order.find(x => viewAllowed(x)) || 'kanban';
}
/* Rechte auf die Oberfläche anwenden (z. B. nach Benutzerwechsel) */
function applyViewAccess() {
    if (!acBudgetViewAllowed() && typeof timeSubView !== 'undefined' && timeSubView === 'budgets') timeSubView = 'tracking';
    try { acApply(); } catch (e) {}
}
