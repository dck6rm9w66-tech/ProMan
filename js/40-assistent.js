/* ProMan · Assistent
   Begleitet neue User: Sobald ein wichtiges Element oder Menü zum ersten Mal sichtbar ist,
   erscheint daneben eine kleine Sprechblase, die erklärt, wofür es da ist. Jeder Hinweis kommt
   nur einmal. Ausschalten jederzeit – in jeder Sprechblase oder unter Einstellungen › Allgemein.
   Zustand: appData.settings.guide = { on, seen: { schlüssel: 1 } } (vom Rückgängig ausgenommen).

   Ein Hinweis: { k, sel, view | modal | open, de/en/fr: [Titel, Text] }
     view  – nur in dieser Ansicht (und ohne offenen Dialog)
     modal – nur wenn dieser Dialog oben liegt
     open  – nur wenn dieses Menü sichtbar ist (z. B. Filter, Glocke)
     ohne  – überall, solange kein Dialog offen ist
   Gezeigt wird der erste ungesehene Hinweis, dessen Element sichtbar im Bild ist. */

const GUIDE_TIPS = [
    /* ── Geöffnete Menüs ── */
    { k: 'm_filter', open: '#filterMenu', sel: '#filterMenu',
      de: ['Filter', 'Schränkt alle Ansichten gleichzeitig ein – z. B. nach Stakeholder, Bucket, Zuständigen oder Risiko. Aktive Filter erscheinen oben als Chips und lassen sich dort einzeln entfernen.'],
      en: ['Filters', 'Narrows all views at once – e.g. by stakeholder, bucket, assignee or risk. Active filters appear as chips at the top and can be removed one by one.'],
      fr: ['Filtres', 'Restreint toutes les vues à la fois – p. ex. par stakeholder, bucket, responsable ou risque. Les filtres actifs apparaissent en haut sous forme de puces.'] },
    { k: 'm_notif', open: '#notifContainer', sel: '#notifContainer',
      de: ['Benachrichtigungen', 'Hier landen Fälligkeiten, Hinweise von Workflows, KI-Ergebnisse und der E-Mail-Ausgang. Ein Klick öffnet das betroffene Element.'],
      en: ['Notifications', 'Due dates, workflow messages, AI results and the email outbox end up here. A click opens the item concerned.'],
      fr: ['Notifications', 'Échéances, messages des workflows, résultats IA et boîte d’envoi e-mail arrivent ici. Un clic ouvre l’élément concerné.'] },
    { k: 'm_export', open: '#exportDropdown .dropdown-content', sel: '#exportDropdown .dropdown-content',
      de: ['Export & Backup', 'Exportiert die aktuelle (gefilterte) Ansicht als Excel, PDF, Word oder Kalender. «Backup herunterladen» sichert alle Daten als Datei – am besten regelmässig.'],
      en: ['Export & backup', 'Exports the current (filtered) view as Excel, PDF, Word or calendar. “Download backup” saves all data to a file – best done regularly.'],
      fr: ['Export & sauvegarde', 'Exporte la vue actuelle (filtrée) en Excel, PDF, Word ou calendrier. « Télécharger la sauvegarde » enregistre toutes les données – idéalement régulièrement.'] },

    /* ── Aufgaben-Dialog ── */
    { k: 't_name', modal: 'taskModal', sel: '#t_project',
      de: ['Aufgabe', 'Gib einen kurzen, eindeutigen Namen ein. Darunter wählst du Stack, Zuständige, Status, Priorität, Stakeholder und Bucket.'],
      en: ['Task', 'Enter a short, clear name. Below it you choose stack, assignee, status, priority, stakeholder and bucket.'],
      fr: ['Tâche', 'Saisis un nom court et clair. En dessous, choisis stack, responsable, statut, priorité, stakeholder et bucket.'] },
    { k: 't_tabs', modal: 'taskModal', sel: '#taskModal .modal-tabs',
      de: ['Reiter der Aufgabe', '«Planung & Zeiten» für Termine, Aufwand, Budget und Wiederholung. «Checkliste & Dateien» für Teilschritte, Beschreibung und Verknüpfungen. «Bewertung» nach dem Abschluss.'],
      en: ['Task tabs', '“Planning & times” for dates, effort, budget and recurrence. “Checklist & files” for sub-steps, description and links. “Rating” after completion.'],
      fr: ['Onglets de la tâche', '« Planification & temps » pour dates, charge, budget et récurrence. « Checklist & fichiers » pour sous-étapes, description et liens. « Évaluation » après la clôture.'] },
    { k: 't_head', modal: 'taskModal', sel: '#task_header_actions',
      de: ['Aktionen', 'Teilen (Export, E-Mail, KI-Bericht), Zeit erfassen und Löschen – für genau diese Aufgabe.'],
      en: ['Actions', 'Share (export, email, AI report), track time and delete – for exactly this task.'],
      fr: ['Actions', 'Partager (export, e-mail, rapport IA), saisir du temps et supprimer – pour cette tâche précisément.'] },
    { k: 't_dates', modal: 'taskModal', sel: '#t_start_date',
      de: ['Start & Fälligkeit', 'Ohne Uhrzeit gilt der ganze Arbeitstag. Die Termine erscheinen in Kalender, Gantt und Hub; Warnungen melden Wochenenden und Abwesenheiten.'],
      en: ['Start & due date', 'Without a time the whole working day applies. Dates appear in calendar, Gantt and hub; warnings flag weekends and absences.'],
      fr: ['Début & échéance', 'Sans heure, toute la journée de travail s’applique. Les dates apparaissent dans le calendrier, le Gantt et le hub.'] },
    { k: 't_effort', modal: 'taskModal', sel: '#t_estTime',
      de: ['Aufwand', 'Deine eigene Schätzung in Stunden. Stunden aus der Checkliste werden automatisch dazugezählt; gebuchte Zeit läuft unter «Bisheriger Aufwand».'],
      en: ['Effort', 'Your own estimate in hours. Hours from the checklist are added automatically; booked time goes to “Spent so far”.'],
      fr: ['Charge', 'Ton estimation en heures. Les heures de la checklist s’ajoutent automatiquement ; le temps saisi va dans « Charge actuelle ».'] },
    { k: 't_rec', modal: 'taskModal', sel: '#t_recurrence',
      de: ['Wiederholung', 'Für wiederkehrende Arbeit: Beim Abschliessen entsteht automatisch die nächste Aufgabe mit neuen Terminen.'],
      en: ['Recurrence', 'For recurring work: when completed, the next task is created automatically with new dates.'],
      fr: ['Récurrence', 'Pour le travail récurrent : à la clôture, la tâche suivante est créée automatiquement avec de nouvelles dates.'] },
    { k: 't_cl', modal: 'taskModal', sel: '#taskModal .clr-quick-wrap',
      de: ['Checkliste', 'Einfach losschreiben – der Punkt entsteht sofort, Datum, Uhrzeit, Stunden und Zuständige kannst du direkt setzen. Punkte lassen sich per Griff verschieben.'],
      en: ['Checklist', 'Just start typing – the item is created immediately and you can set date, time, hours and assignee right away. Drag items by their handle.'],
      fr: ['Checklist', 'Commence à écrire – le point est créé aussitôt ; date, heure, heures et responsable se règlent directement. Déplace les points par leur poignée.'] },
    { k: 't_desc', modal: 'taskModal', sel: '#t_desc_rte',
      de: ['Beschreibung', 'Formatierter Text mit Listen und Links. Mit dem Zauberstab-Knopf überarbeitet die KI den Text (wenn eingeschaltet).'],
      en: ['Description', 'Formatted text with lists and links. The magic-wand button lets the AI rewrite the text (if enabled).'],
      fr: ['Description', 'Texte formaté avec listes et liens. Le bouton baguette magique fait réécrire le texte par l’IA (si activée).'] },
    { k: 't_att', modal: 'taskModal', sel: '#t_att_sec .att-add',
      de: ['Dateien & Verknüpfungen', 'Verknüpfe Dateien, Ordner oder Webseiten. Eine Vorschau erscheint links; «Link öffnen» öffnet sie direkt.'],
      en: ['Files & links', 'Link files, folders or web pages. A preview appears on the left; “Open link” opens them directly.'],
      fr: ['Fichiers & liens', 'Relie fichiers, dossiers ou pages web. Un aperçu apparaît à gauche ; « Ouvrir le lien » les ouvre directement.'] },
    /* ── Stack-Dialog ── */
    { k: 's_tabs', modal: 'stackModal', sel: '#stackModal .modal-tabs, #stackModal .stack-tabs',
      de: ['Stack', 'Ein Stack bündelt zusammengehörige Aufgaben zu einem Projekt. Unter «Notizen & Meilensteine» planst du die wichtigen Etappen.'],
      en: ['Stack', 'A stack bundles related tasks into a project. Under “Notes & milestones” you plan the key stages.'],
      fr: ['Stack', 'Un stack regroupe des tâches liées en un projet. Sous « Notes & jalons », tu planifies les étapes clés.'] },
    { k: 's_ms', modal: 'stackModal', sel: '#stackModal .clr-quick-wrap',
      de: ['Meilensteine', 'Wichtige Etappen des Stacks mit Datum – sie erscheinen im Kalender, im Gantt und in den KI-Berichten.'],
      en: ['Milestones', 'Key stages of the stack with a date – they show in calendar, Gantt and AI reports.'],
      fr: ['Jalons', 'Étapes clés du stack avec date – visibles dans le calendrier, le Gantt et les rapports IA.'] },
    /* ── Einstellungen ── */
    { k: 'set_tabs', modal: 'settingsModal', sel: '#settingsModal .modal-tabs',
      de: ['Einstellungen', 'Allgemein, Arbeitszeiten, Stammdaten (Stakeholder, Buckets, Status), Benutzer, KI und Vorlagen. Änderungen gelten sofort.'],
      en: ['Settings', 'General, working hours, master data (stakeholders, buckets, statuses), users, AI and templates. Changes apply immediately.'],
      fr: ['Paramètres', 'Général, horaires, données de base (stakeholders, buckets, statuts), utilisateurs, IA et modèles. Les changements s’appliquent aussitôt.'] },
    { k: 'set_guide', modal: 'settingsModal', sel: '#set_guide_box',
      de: ['Assistent', 'Hier schaltest du mich aus oder wieder ein. «Hinweise erneut zeigen» startet alle Erklärungen von vorn.'],
      en: ['Assistant', 'Turn me off or back on here. “Show tips again” restarts all explanations.'],
      fr: ['Assistant', 'Désactive-moi ou réactive-moi ici. « Réafficher les conseils » relance toutes les explications.'] },
    /* ── Suche, KI, Workflow-Editor ── */
    { k: 'srch', modal: 'searchModal', sel: '#searchModal input',
      de: ['Suche', 'Findet Aufgaben, Stacks, Notizen, Checklistenpunkte und Dateien. Mit eingeschalteter KI kannst du auch Fragen stellen.'],
      en: ['Search', 'Finds tasks, stacks, notes, checklist items and files. With AI on you can also ask questions.'],
      fr: ['Recherche', 'Trouve tâches, stacks, notes, points de checklist et fichiers. Avec l’IA activée, tu peux aussi poser des questions.'] },
    { k: 'ai_home', modal: 'aiModal', sel: '#aiModal #aiTitle',
      de: ['KI-Assistent', 'Aufgaben aus Text erstellen, Fragen zu deinen Daten stellen und Wochen-, Monats- oder Projektberichte schreiben lassen – alles lokal auf deinem Gerät.'],
      en: ['AI assistant', 'Create tasks from text, ask about your data and have weekly, monthly or project reports written – all locally on your device.'],
      fr: ['Assistant IA', 'Crée des tâches à partir de texte, pose des questions sur tes données et fais rédiger des rapports – le tout en local sur ton appareil.'] },
    { k: 'wf_when', modal: 'wfEditorModal', sel: '#wf_when_row',
      de: ['WENN', 'Der Auslöser: ein Ereignis (z. B. «Aufgabe abgeschlossen»), ein Zustand (z. B. «überfällig») oder eine Uhrzeit («Es ist Montag, 08:00»).'],
      en: ['IF', 'The trigger: an event (e.g. “task completed”), a state (e.g. “overdue”) or a time (“It is Monday, 08:00”).'],
      fr: ['SI', 'Le déclencheur : un événement (p. ex. « tâche terminée »), un état (p. ex. « en retard ») ou une heure (« Il est lundi, 08:00 »).'] },
    { k: 'wf_then', modal: 'wfEditorModal', sel: '#wf_edit_actions_list',
      de: ['DANN', 'Was passieren soll – thematisch gruppiert: Status, Termine, Checkliste, Benachrichtigungen, KI-Berichte und mehr. Mehrere Aktionen sind möglich.'],
      en: ['THEN', 'What should happen – grouped by topic: status, dates, checklist, notifications, AI reports and more. Several actions are possible.'],
      fr: ['ALORS', 'Ce qui doit se passer – groupé par thème : statut, dates, checklist, notifications, rapports IA, etc. Plusieurs actions possibles.'] },
    { k: 'wf_run', modal: 'wfEditorModal', sel: '#wfEditorModal .wf-run-btn',
      de: ['Testen & Ausführen', '«Workflow testen» zeigt, was passieren würde, ohne etwas zu ändern. «Ausführen» wendet die Aktionen sofort an – rückgängig machbar.'],
      en: ['Test & run', '“Test workflow” shows what would happen without changing anything. “Run” applies the actions immediately – undoable.'],
      fr: ['Tester & exécuter', '« Tester le workflow » montre ce qui se passerait sans rien changer. « Exécuter » applique les actions aussitôt – annulable.'] },

    /* ── Ansichten ── */
    { k: 'v_hub', view: 'today', sel: '#mainContainer .wk-hero',
      de: ['Hub – dein Tag', 'Zeigt Soll- und Ist-Arbeitszeit des Tages. Die Markierung auf der Schiene zeigt, wie weit dein Soll fortgeschritten ist; mit «Zeit buchen» erfasst du Zeit.'],
      en: ['Hub – your day', 'Shows target and actual working time for today. The marker on the track shows how far your target has progressed; “Book time” records time.'],
      fr: ['Hub – ta journée', 'Affiche le temps de travail prévu et réel du jour. Le repère sur la barre montre l’avancement ; « Saisir du temps » enregistre du temps.'] },
    { k: 'v_hub_side', view: 'today', sel: '#mainContainer .wk-today-side',
      de: ['Heute & demnächst', 'Was heute und in den nächsten Tagen fällig ist. Ein Klick öffnet die Aufgabe direkt.'],
      en: ['Today & upcoming', 'What is due today and in the coming days. A click opens the task directly.'],
      fr: ['Aujourd’hui & bientôt', 'Ce qui arrive à échéance aujourd’hui et prochainement. Un clic ouvre la tâche.'] },
    { k: 'v_hub_widgets', view: 'today', sel: '#hwGrid',
      de: ['Widgets', 'Kennzahlen und Diagramme zu Aufwand, Prioritäten und Trends. Fahre über eine Kachel und ziehe am Strich oben, um sie zu verschieben.'],
      en: ['Widgets', 'Key figures and charts on effort, priorities and trends. Hover a tile and drag the bar at the top to move it.'],
      fr: ['Widgets', 'Indicateurs et graphiques sur la charge, les priorités et les tendances. Survole une tuile et tire la barre en haut pour la déplacer.'] },
    { k: 'v_kanban_col', view: 'kanban', sel: '#mainContainer .kanban-column',
      de: ['Kanban-Spalten', 'Jede Spalte ist ein Status. Ziehe Karten von links nach rechts, wenn die Arbeit fortschreitet – ganz rechts ist «Abgeschlossen».'],
      en: ['Kanban columns', 'Each column is a status. Drag cards from left to right as work progresses – the far right is “Completed”.'],
      fr: ['Colonnes Kanban', 'Chaque colonne est un statut. Fais glisser les cartes de gauche à droite au fil du travail – tout à droite : « Terminé ».'] },
    { k: 'v_kanban_card', view: 'kanban', sel: '#mainContainer .task-card',
      de: ['Aufgabenkarte', 'Zeigt Stack, Stakeholder, Fälligkeit, Checkliste und Aufwand. Klick öffnet die Aufgabe; die Knöpfe rechts oben buchen Zeit oder schliessen ab.'],
      en: ['Task card', 'Shows stack, stakeholder, due date, checklist and effort. A click opens the task; the buttons top right book time or complete it.'],
      fr: ['Carte de tâche', 'Affiche stack, stakeholder, échéance, checklist et charge. Un clic ouvre la tâche ; les boutons en haut à droite saisissent du temps ou la terminent.'] },
    { k: 'v_risk', sel: '#mainContainer .wk-c-risk',
      de: ['Risiko-Prognose', 'ProMan schätzt aus Aufwand, Restzeit und Auslastung, ob ein Termin wackelt. Fahre darüber für die Begründung.'],
      en: ['Risk forecast', 'ProMan estimates from effort, remaining time and workload whether a deadline is at risk. Hover for the reason.'],
      fr: ['Prévision de risque', 'ProMan estime, d’après la charge, le temps restant et l’occupation, si une échéance est menacée. Survole pour la raison.'] },
    { k: 'v_stacks', view: 'stacks', sel: '#mainContainer .draggable-item',
      de: ['Stacks', 'Projekte mit Fortschritt, Terminen und Aufgaben. Klick öffnet den Stack; über die Kopfzeile sortierst und filterst du.'],
      en: ['Stacks', 'Projects with progress, dates and tasks. A click opens the stack; the toolbar sorts and filters.'],
      fr: ['Stacks', 'Projets avec avancement, dates et tâches. Un clic ouvre le stack ; la barre d’outils trie et filtre.'] },
    { k: 'v_lens', sel: '#wkLensrail:not([hidden])',
      de: ['Ansichten des Bereichs', 'Dieselben Aufgaben in anderer Form – z. B. als Stacks, Liste, Kalender oder Gantt. Einfach oben umschalten.'],
      en: ['Views of this area', 'The same tasks in another form – e.g. stacks, list, calendar or Gantt. Just switch at the top.'],
      fr: ['Vues de cette zone', 'Les mêmes tâches sous une autre forme – p. ex. stacks, liste, calendrier ou Gantt. Change simplement en haut.'] },
    { k: 'v_list', view: 'list', sel: '#mainContainer .data-table',
      de: ['Liste', 'Alle Aufgaben als Tabelle. Spaltenköpfe sortieren, ein Klick auf eine Zeile öffnet die Aufgabe.'],
      en: ['List', 'All tasks as a table. Column headers sort, a click on a row opens the task.'],
      fr: ['Liste', 'Toutes les tâches en tableau. Les en-têtes trient, un clic sur une ligne ouvre la tâche.'] },
    { k: 'v_cal', view: 'schedule', sel: '#mainContainer .calendar-grid',
      de: ['Kalender', 'Aufgaben, Checklistenpunkte und Meilensteine nach Datum. Oben wechselst du zwischen Tag, Woche, Monat und Jahr.'],
      en: ['Calendar', 'Tasks, checklist items and milestones by date. At the top you switch between day, week, month and year.'],
      fr: ['Calendrier', 'Tâches, points de checklist et jalons par date. En haut, passe du jour à la semaine, au mois ou à l’année.'] },
    { k: 'v_gantt', view: 'timeline', sel: '#mainContainer .gantt-bar',
      de: ['Gantt', 'Balken zeigen die Laufzeit. Ziehen verschiebt den Zeitraum, der Rand rechts ändert die Dauer. Die rote Linie ist heute.'],
      en: ['Gantt', 'Bars show the duration. Drag to move the period, the right edge changes the length. The red line is today.'],
      fr: ['Gantt', 'Les barres montrent la durée. Fais glisser pour déplacer, le bord droit change la longueur. La ligne rouge est aujourd’hui.'] },
    { k: 'v_notes', view: 'notes', sel: '#notesLeftPane',
      de: ['Notizen', 'Freie Notizen, unabhängig von Aufgaben. Links die Liste, rechts der Editor – es wird automatisch gespeichert.'],
      en: ['Notes', 'Free notes, independent of tasks. List on the left, editor on the right – saved automatically.'],
      fr: ['Notes', 'Notes libres, indépendantes des tâches. Liste à gauche, éditeur à droite – enregistrement automatique.'] },
    { k: 'v_cl', view: 'checklists', sel: '#mainContainer .checklist-item',
      de: ['Checklisten', 'Alle offenen Punkte aus allen Aufgaben an einem Ort. Abhaken, terminieren und Stunden eintragen geht direkt hier.'],
      en: ['Checklists', 'All open items from all tasks in one place. Check off, schedule and enter hours right here.'],
      fr: ['Checklists', 'Tous les points ouverts de toutes les tâches au même endroit. Coche, planifie et saisis les heures ici.'] },
    { k: 'v_ms', view: 'milestones', sel: '#mainContainer .pm-toolbar',
      de: ['Meilensteine', 'Die wichtigen Etappen aller Stacks im Überblick – mit Datum und Status.'],
      en: ['Milestones', 'The key stages of all stacks at a glance – with date and status.'],
      fr: ['Jalons', 'Les étapes clés de tous les stacks en un coup d’œil – avec date et statut.'] },
    { k: 'v_sh', view: 'stakeholder', sel: '#mainContainer .wh-chart-wrap',
      de: ['Stakeholder', 'Aufgaben und Aufwand pro Kunde bzw. Auftraggeber. Das Diagramm zeigt die gebuchten Stunden.'],
      en: ['Stakeholders', 'Tasks and effort per client. The chart shows booked hours.'],
      fr: ['Stakeholders', 'Tâches et charge par client. Le graphique montre les heures saisies.'] },
    { k: 'v_bk', view: 'buckets', sel: '#mainContainer .wh-chart-wrap',
      de: ['Buckets', 'Aufgaben nach Kategorie (z. B. Design, Druck). So siehst du, wohin deine Zeit fliesst.'],
      en: ['Buckets', 'Tasks by category (e.g. design, print). Shows where your time goes.'],
      fr: ['Buckets', 'Tâches par catégorie (p. ex. design, impression). Montre où va ton temps.'] },
    { k: 'v_dep', view: 'dependencies', sel: '#mainContainer .dep-canvas',
      de: ['Abhängigkeiten', 'Welche Aufgabe auf welche wartet. Verbinde Elemente, um Reihenfolgen festzulegen – Verzögerungen werden so sichtbar.'],
      en: ['Dependencies', 'Which task waits for which. Connect items to set an order – delays become visible.'],
      fr: ['Dépendances', 'Quelle tâche attend laquelle. Relie les éléments pour fixer un ordre – les retards deviennent visibles.'] },
    { k: 'v_wf', view: 'workflows', sel: '#mainContainer .wfv-head-r',
      de: ['Workflows', 'Automatisieren wiederkehrende Schritte: WENN etwas passiert, DANN macht ProMan etwas – z. B. Termine setzen, benachrichtigen oder KI-Berichte schicken.'],
      en: ['Workflows', 'Automate recurring steps: IF something happens, THEN ProMan does something – e.g. set dates, notify or send AI reports.'],
      fr: ['Workflows', 'Automatisent les étapes récurrentes : SI quelque chose se passe, ALORS ProMan agit – p. ex. dates, notifications ou rapports IA.'] },
    { k: 'v_wf_card', view: 'workflows', sel: '#mainContainer .wfv-card',
      de: ['Workflow-Kachel', 'Zeigt WENN/DANN als Satz und welche Elemente betroffen sind. ▶ führt ihn sofort aus, der Schalter (de)aktiviert ihn.'],
      en: ['Workflow tile', 'Shows IF/THEN as a sentence and which items are affected. ▶ runs it now, the switch (de)activates it.'],
      fr: ['Tuile de workflow', 'Affiche SI/ALORS en phrase et les éléments concernés. ▶ l’exécute aussitôt, l’interrupteur l’(dés)active.'] },
    { k: 'v_time', view: 'time', sel: '#new_timer_task, #mainContainer .tt-head-cta',
      de: ['Zeiterfassung', 'Starte einen Timer für eine Aufgabe oder buche Zeit manuell. Der Kalender darunter zeigt Soll und Ist pro Tag.'],
      en: ['Time tracking', 'Start a timer for a task or book time manually. The calendar below shows target and actual per day.'],
      fr: ['Saisie du temps', 'Lance un chrono pour une tâche ou saisis du temps manuellement. Le calendrier montre prévu et réel par jour.'] },
    { k: 'v_time_kpi', view: 'time', sel: '#mainContainer .tt-kpis',
      de: ['Auswertung', 'Stunden im gewählten Zeitraum – nach Stakeholder, Bucket oder Aufgabe aufgeschlüsselt.'],
      en: ['Report', 'Hours in the chosen period – broken down by stakeholder, bucket or task.'],
      fr: ['Rapport', 'Heures sur la période choisie – par stakeholder, bucket ou tâche.'] },

    /* ── Immer sichtbare Bedienelemente ── */
    { k: 'g_nav', sel: '.wk-rail .wk-rail-item, .wk-tabbar .wk-tab',
      de: ['Navigation', 'Hier wechselst du zwischen den Bereichen: Hub, Kanban, Arbeit, Wissen, Verwaltung und Zeit.'],
      en: ['Navigation', 'Switch between the areas here: hub, Kanban, work, knowledge, administration and time.'],
      fr: ['Navigation', 'Passe ici d’une zone à l’autre : hub, Kanban, travail, savoir, administration et temps.'] },
    { k: 'g_new', sel: '#wkRailNew, .wk-fab',
      de: ['Neu anlegen', 'Erstellt eine neue Aufgabe oder einen neuen Stack – von überall aus.'],
      en: ['Create', 'Creates a new task or stack – from anywhere.'],
      fr: ['Créer', 'Crée une nouvelle tâche ou un nouveau stack – depuis n’importe où.'] },
    { k: 'g_search', sel: '.topbar-actions [onclick="openSearchModal()"]',
      de: ['Suche', 'Durchsucht alles – Aufgaben, Stacks, Notizen und Dateien. Tastenkürzel: Strg+K.'],
      en: ['Search', 'Searches everything – tasks, stacks, notes and files. Shortcut: Ctrl+K.'],
      fr: ['Recherche', 'Cherche partout – tâches, stacks, notes et fichiers. Raccourci : Ctrl+K.'] },
    { k: 'g_filter', sel: '#mainFilterDropdown > button',
      de: ['Filter', 'Blendet Aufgaben nach Stakeholder, Bucket, Zuständigen oder Risiko aus – in allen Ansichten gleichzeitig.'],
      en: ['Filter', 'Hides tasks by stakeholder, bucket, assignee or risk – in all views at once.'],
      fr: ['Filtre', 'Masque les tâches par stakeholder, bucket, responsable ou risque – dans toutes les vues.'] },
    { k: 'g_notif', sel: '.topbar-actions [onclick="toggleNotifMenu(event)"]',
      de: ['Glocke', 'Benachrichtigungen zu Fälligkeiten, Workflows und KI-Ergebnissen. Die Zahl zeigt Ungelesenes.'],
      en: ['Bell', 'Notifications about due dates, workflows and AI results. The number shows unread items.'],
      fr: ['Cloche', 'Notifications sur les échéances, workflows et résultats IA. Le chiffre indique les non-lus.'] },
    { k: 'g_ai', sel: '.topbar-actions .ai-top-btn',
      de: ['KI', 'Öffnet den KI-Assistenten: Aufgaben aus Text, Fragen und Berichte.'],
      en: ['AI', 'Opens the AI assistant: tasks from text, questions and reports.'],
      fr: ['IA', 'Ouvre l’assistant IA : tâches à partir de texte, questions et rapports.'] },
    { k: 'g_settings', sel: '#wkUserChip, #wkMoreChip',
      de: ['Profil & Einstellungen', 'Arbeitszeiten, Stammdaten, Benutzer, KI und Vorlagen – und hier schaltest du auch mich, den Assistenten, aus.'],
      en: ['Profile & settings', 'Working hours, master data, users, AI and templates – and this is where you turn me, the assistant, off.'],
      fr: ['Profil & paramètres', 'Horaires, données de base, utilisateurs, IA et modèles – c’est aussi ici que tu me désactives, moi l’assistant.'] },
    { k: 'g_export', sel: '#exportDropdown > button, #wkRailExport',
      de: ['Export & Backup', 'Daten exportieren oder ein Backup speichern.'],
      en: ['Export & backup', 'Export data or save a backup.'],
      fr: ['Export & sauvegarde', 'Exporter les données ou enregistrer une sauvegarde.'] },
];

const GUIDE = { cur: null, el: null, bubble: null, ring: null, timer: 0, quietUntil: 0, raf: 0 };
function guideLang() { const l = (appData && appData.settings && appData.settings.language) || 'de'; return ['de', 'en', 'fr'].includes(l) ? l : 'de'; }
function guideCfg() {
    const s = appData.settings;
    if (!s.guide || typeof s.guide !== 'object') s.guide = { on: false, seen: {} };
    if (!s.guide.seen || typeof s.guide.seen !== 'object') s.guide.seen = {};
    return s.guide;
}
function guideOn() { try { return !!(appData.settings.guide && appData.settings.guide.on); } catch (e) { return false; } }
function guideSetOn(on, opts) {
    const o = opts || {}, c = guideCfg();
    c.on = !!on;
    try { saveToLocal(true); } catch (e) {}
    guideSyncSetting();
    if (c.on) guideKick(o.silent ? 1500 : 500); else guideHide();
    if (!o.silent) {
        if (on) showToast(_t('guide_on_toast'));
        else if (typeof _rawToast === 'function') _rawToast(`${escapeHtml(_t('guide_off_toast'))} <button type="button" class="secondary toast-undo" onclick="guideSetOn(true)">${escapeHtml(_t('undo'))}</button>`, 'success');
        else showToast(_t('guide_off_toast'));
    }
}
function guideReset() {
    guideCfg().seen = {};
    try { saveToLocal(true); } catch (e) {}
    if (!guideOn()) guideSetOn(true, { silent: true }); else guideKick(600);
    showToast(_t('guide_reset_toast'));
}
function guideSyncSetting() { const c = document.getElementById('set_guide_on'); if (c) c.checked = guideOn(); }

/* ---------- Wann ist ein Hinweis dran? ---------- */
function guideTopModal() {
    /* oberster offener Dialog (höchster z-index, bei Gleichstand der spätere im DOM) */
    const act = [...document.querySelectorAll('.modal-overlay.active')].filter(m => getComputedStyle(m).display !== 'none');
    if (!act.length) return '';
    const z = m => parseInt(getComputedStyle(m).zIndex, 10) || 0;
    let top = act[0]; act.forEach(m => { if (z(m) >= z(top)) top = m; });
    return top.id || '_';
}
function guideVisible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (r.bottom < 8 || r.top > vh - 8 || r.right < 8 || r.left > vw - 8) return false;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) return false;
    return true;
}
function guideFind(tip) {
    const els = document.querySelectorAll(tip.sel);
    for (const el of els) if (guideVisible(el)) return el;
    return null;
}
function guideCtxOk(tip, modal) {
    if (tip.open) return !!guideFind({ sel: tip.open });
    if (tip.modal) return modal === tip.modal;
    if (modal) return false;
    if (tip.view) return typeof currentView !== 'undefined' && currentView === tip.view;
    return true;
}
function guideEligible() {
    const seen = guideCfg().seen, modal = guideTopModal();
    const anyOpenMenu = GUIDE_TIPS.some(t => t.open && !seen[t.k] && guideFind({ sel: t.open }));
    /* Reihenfolge: offenes Menü → Dialog → aktuelle Ansicht → allgemeine Bedienelemente */
    const prio = t => t.open ? 0 : t.modal ? 1 : t.view ? 2 : 3;
    return GUIDE_TIPS.filter(t => !seen[t.k] && (!anyOpenMenu || t.open) && guideCtxOk(t, modal))
        .map((t, i) => [t, i]).sort((a, b) => prio(a[0]) - prio(b[0]) || a[1] - b[1]).map(x => x[0]);
}
function guideBusy() {
    if (document.querySelector('.onb-overlay')) return true;
    if (document.body.classList.contains('hw-dragging-on') || document.body.classList.contains('is-dragging')) return true;
    if (Date.now() < GUIDE.quietUntil) return true;
    const a = document.activeElement;
    /* Nur beim Schreiben warten (Text-, Zahl-, Datumsfelder, Editor) – nicht bei Schaltern, Knöpfen oder Auswahllisten */
    const typing = a && a !== document.body && (a.isContentEditable || a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|color|file|hidden)$/i.test(a.type || 'text')));
    if (typing && !(GUIDE.el && GUIDE.el.contains(a))) return true;
    return false;
}

/* ---------- Anzeige ---------- */
function guideTick() {
    if (!guideOn()) { guideHide(); return; }
    if (GUIDE.cur) {
        /* Aktueller Hinweis noch gültig? Sonst ausblenden (ohne als gesehen zu markieren) */
        const modal = guideTopModal();
        if (!guideCtxOk(GUIDE.cur, modal) || !guideVisible(GUIDE.el)) { guideHide(); }
        else {
            /* Nach Ansichtswechsel: ein Hinweis zur neuen Ansicht geht einem allgemeinen vor */
            const prio = t => t.open ? 0 : t.modal ? 1 : t.view ? 2 : 3;
            const best = guideEligible().find(t => guideFind(t));
            if (best && best !== GUIDE.cur && prio(best) < prio(GUIDE.cur)) { guideShow(best, guideFind(best)); return; }
            guidePlace(); return;
        }
    }
    if (guideBusy()) return;
    for (const tip of guideEligible()) { const el = guideFind(tip); if (el) { guideShow(tip, el); return; } }
}
function guideKick(ms) { clearTimeout(GUIDE.timer); GUIDE.timer = setTimeout(guideTick, ms == null ? 400 : ms); }
function guideHide() {
    GUIDE.cur = null; GUIDE.el = null;
    if (GUIDE.bubble) { GUIDE.bubble.remove(); GUIDE.bubble = null; }
    if (GUIDE.ring) { GUIDE.ring.remove(); GUIDE.ring = null; }
}
function guideShow(tip, el) {
    guideHide();
    GUIDE.cur = tip; GUIDE.el = el;
    const [title, text] = tip[guideLang()] || tip.de;
    const here = guideEligible().filter(t => guideFind(t));
    const more = Math.max(0, here.filter(t => t !== tip).length);   /* weitere Hinweise auf diesem Bildschirm */
    const ring = document.createElement('div'); ring.className = 'guide-ring'; ring.setAttribute('aria-hidden', 'true');
    const b = document.createElement('div'); b.className = 'guide-bubble'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-live', 'polite'); b.setAttribute('aria-label', title);
    b.innerHTML = `<span class="guide-arrow" aria-hidden="true"></span>
        <div class="guide-head"><span class="guide-badge"><i class="fas fa-hands-helping"></i> ${escapeHtml(_t('guide_name'))}</span>
            ${more ? `<span class="guide-count">${escapeHtml(_tf('guide_more', { n: more }))}</span>` : ''}
            <button type="button" class="guide-x" aria-label="${escapeHtml(_t('close'))}" title="${escapeHtml(_t('close'))}"><i class="fas fa-xmark"></i></button></div>
        <h4>${escapeHtml(title)}</h4><p>${escapeHtml(text)}</p>
        <div class="guide-foot">
            <button type="button" class="guide-link guide-off">${escapeHtml(_t('guide_turn_off'))}</button>
            ${more ? `<button type="button" class="guide-link guide-skip">${escapeHtml(_t('guide_skip_here'))}</button>` : ''}
            <button type="button" class="guide-next">${escapeHtml(_t(more ? 'guide_next' : 'guide_ok'))}</button>
        </div>`;
    document.body.appendChild(ring); document.body.appendChild(b);
    GUIDE.ring = ring; GUIDE.bubble = b;
    const seen = k => { guideCfg().seen[k] = 1; try { saveToLocal(true); } catch (e) {} };
    b.querySelector('.guide-x').onclick = () => { seen(tip.k); guideHide(); guideKick(500); };
    b.querySelector('.guide-next').onclick = () => { seen(tip.k); guideHide(); guideKick(60); };
    b.querySelector('.guide-off').onclick = () => { seen(tip.k); guideSetOn(false); };
    const sk = b.querySelector('.guide-skip'); if (sk) sk.onclick = () => { here.forEach(t => { guideCfg().seen[t.k] = 1; }); try { saveToLocal(true); } catch (e) {} guideHide(); guideKick(1200); };
    guidePlace();
    try { if (typeof PM !== 'undefined' && PM.run) PM.run(b, { opacity: [0, 1], y: [6, 0], scale: [.98, 1] }, { duration: .22, ease: PM.EASE_OUT }); } catch (e) {}
}
function guidePlace() {
    const b = GUIDE.bubble, el = GUIDE.el; if (!b || !el) return;
    const r = el.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, gap = 12, pad = 8;
    /* Ring um das Element (bei grossen Bereichen nur dezent) */
    const big = r.width * r.height > vw * vh * 0.25;
    Object.assign(GUIDE.ring.style, { left: (r.left - 4) + 'px', top: (r.top - 4) + 'px', width: (r.width + 8) + 'px', height: (r.height + 8) + 'px' });
    GUIDE.ring.classList.toggle('is-big', big);
    const bw = Math.min(330, vw - 2 * pad);
    b.style.width = bw + 'px';
    const bh = b.offsetHeight;
    let top, side, left;
    const cx = r.left + r.width / 2;
    if (vh - r.bottom - gap >= bh + pad) { top = r.bottom + gap; side = 'below'; }
    else if (r.top - gap >= bh + pad) { top = r.top - gap - bh; side = 'above'; }
    if (side) left = Math.max(pad, Math.min(vw - bw - pad, cx - bw / 2));
    else if (big) {
        /* Grosser Bereich ohne Platz daneben: Sprechblase unten mittig, damit der Bereich sichtbar bleibt */
        const tab = document.querySelector('.wk-tabbar'), tr = tab ? tab.getBoundingClientRect() : null, tabH = tr && tr.height > 0 && getComputedStyle(tab).display !== 'none' ? (vh - tr.top) : 0;
        top = vh - tabH - bh - 16; left = Math.max(pad, (vw - bw) / 2 + (vw > 900 ? 40 : 0)); side = 'over';
    } else {
        /* Rechts oder links daneben, sonst über dem Element */
        if (vw - r.right - gap >= bw + pad) { left = r.right + gap; side = 'right'; }
        else if (r.left - gap >= bw + pad) { left = r.left - gap - bw; side = 'left'; }
        else { left = Math.max(pad, Math.min(vw - bw - pad, cx - bw / 2)); side = 'over'; }
        top = Math.max(pad, Math.min(vh - bh - pad, r.top + r.height / 2 - bh / 2));
    }
    b.style.left = left + 'px'; b.style.top = top + 'px';
    b.dataset.side = side;
    const arrow = b.querySelector('.guide-arrow');
    if (arrow) {
        if (side === 'left' || side === 'right') { arrow.style.left = ''; arrow.style.top = Math.max(16, Math.min(bh - 16, r.top + r.height / 2 - top)) + 'px'; }
        else { arrow.style.top = ''; arrow.style.left = Math.max(16, Math.min(bw - 16, cx - left)) + 'px'; }
    }
}
function guideOnUserAction(ev) {
    if (GUIDE.bubble && ev && ev.target && GUIDE.bubble.contains(ev.target)) return;   /* Klicks in der Sprechblase selbst */
    GUIDE.quietUntil = Date.now() + 1200;   /* nicht mitten in eine Bedienung hineinplatzen */
    if (GUIDE.cur && GUIDE.el && ev && ev.target && GUIDE.el.contains(ev.target) && !(GUIDE.bubble && GUIDE.bubble.contains(ev.target))) {
        /* Das erklärte Element wurde benutzt → Hinweis ist erledigt */
        guideCfg().seen[GUIDE.cur.k] = 1; try { saveToLocal(true); } catch (e) {}
        guideHide();
    }
    if (guideOn()) guideKick(1400);
}
(function guideInit() {
    document.addEventListener('pointerdown', guideOnUserAction, true);
    document.addEventListener('keydown', () => { GUIDE.quietUntil = Date.now() + 900; }, true);
    document.addEventListener('focusout', () => { if (guideOn()) guideKick(900); }, true);
    const re = () => { if (!GUIDE.bubble) return; cancelAnimationFrame(GUIDE.raf); GUIDE.raf = requestAnimationFrame(guidePlace); };
    window.addEventListener('resize', re); window.addEventListener('scroll', re, true);
    /* Leichter Takt: prüft nur, wenn eingeschaltet (Ansichtswechsel, Dialoge, Menüs) */
    setInterval(() => { if (guideOn()) guideTick(); }, 1100);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && GUIDE.cur) { guideCfg().seen[GUIDE.cur.k] = 1; try { saveToLocal(true); } catch (x) {} guideHide(); } });
})();
