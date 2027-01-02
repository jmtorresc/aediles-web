/**
 * Novedades de la web, de la más reciente a la más antigua (docs/publicacion.md#servidor-y-web):
 * en cada versión se añade aquí su entrada, en español y en inglés, a la vez que se sube
 * `version` en package.json.
 */
export type ReleaseLocale = 'es' | 'en'

export interface Release {
  version: string
  /** AAAA-MM-DD */
  date: string
  title: Record<ReleaseLocale, string>
  notes: Record<ReleaseLocale, string[]>
}

/** Versión de esta compilación (package.json). */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'

export const RELEASES: Release[] = [
  {
    version: '0.17.5',
    date: '2027-01-02',
    title: { es: 'Un aro más fino en el emblema', en: 'A thinner ring on the emblem' },
    notes: {
      es: ['El aro del emblema es más fino y la figura se ve un poco más grande.'],
      en: ['The emblem has a thinner ring and its figure looks slightly larger.'],
    },
  },
  {
    version: '0.17.4',
    date: '2027-01-02',
    title: { es: 'El mismo icono en todos los tamaños', en: 'The same icon at every size' },
    notes: {
      es: ['El emblema se ve con su dibujo completo también en los tamaños pequeños.'],
      en: ['The emblem now shows its full drawing at small sizes too.'],
    },
  },
  {
    version: '0.17.3',
    date: '2027-01-02',
    title: { es: 'Icono nuevo', en: 'New icon' },
    notes: {
      es: ['Aediles estrena emblema: un romano que escribe en su tablilla, en marfil y verde.'],
      en: ['Aediles has a new emblem: a Roman writing on his tablet, in ivory and green.'],
    },
  },
  {
    version: '0.17.2',
    date: '2027-01-01',
    title: { es: 'Icono nuevo', en: 'New icon' },
    notes: {
      es: ['Aediles estrena emblema: un tablero de tarjetas con marco romano, en bronce y verde.'],
      en: ['Aediles has a new emblem: a card board in a Roman frame, in bronze and green.'],
    },
  },
  {
    version: '0.17.1',
    date: '2027-01-01',
    title: { es: 'Página 404 nueva', en: 'New 404 page' },
    notes: {
      es: ['Las direcciones que no existen tienen ahora su propia página: el edil busca la tarjeta perdida y te da una excusa.'],
      en: ['Addresses that do not exist now have their own page: the aedile looks for the lost card and gives you an excuse.'],
    },
  },
  {
    version: '0.17.0',
    date: '2026-12-31',
    title: { es: 'Descartar avisos', en: 'Dismiss notifications' },
    notes: {
      es: ['Los avisos se pueden descartar, de uno en uno o todos a la vez, para que dejen de aparecer en todos tus dispositivos.'],
      en: ['Notifications can be dismissed, one by one or all at once, so they no longer appear on any of your devices.'],
    },
  },
  {
    version: '0.16.2',
    date: '2026-12-27',
    title: { es: 'Correcciones de seguridad', en: 'Security fixes' },
    notes: {
      es: [
        'Cerrar sesión termina siempre, aunque falle la red, y borra los borradores guardados en el navegador.',
        'Los adjuntos de tipo enlace muestran el dominio al que llevan.',
      ],
      en: [
        'Signing out always completes, even if the network fails, and clears the drafts saved in the browser.',
        'Link attachments show the domain they lead to.',
      ],
    },
  },
  {
    version: '0.16.1',
    date: '2026-12-26',
    title: { es: 'Icono nuevo', en: 'New icon' },
    notes: {
      es: ['Aediles estrena emblema: un edil romano con su tablero, en bronce y verde.'],
      en: ['Aediles has a new emblem: a Roman aedile with his board, in bronze and green.'],
    },
  },
  {
    version: '0.16.0',
    date: '2026-12-25',
    title: { es: 'Borrar tus datos', en: 'Erase your data' },
    notes: {
      es: ['En Ajustes puedes borrar todo tu contenido y conservar la cuenta, que queda como recién creada.'],
      en: ['In Settings you can erase all your content and keep the account, which is left as if it were new.'],
    },
  },
  {
    version: '0.15.1',
    date: '2026-12-25',
    title: { es: 'Código abierto', en: 'Open source' },
    notes: {
      es: ['El código de la web es público, y «Acerca de» enlaza a él.'],
      en: ['The code of the web app is public, and “About” links to it.'],
    },
  },
  {
    version: '0.15.0',
    date: '2026-12-25',
    title: { es: 'Términos de uso, denuncias y bloqueos', en: 'Terms of use, reports and blocks' },
    notes: {
      es: [
        'Antes de empezar se aceptan los términos de uso, que se pueden leer junto a la política de privacidad en Preferencias.',
        '«Denunciar…» en tarjetas, comentarios, adjuntos, tableros y personas: llega a quien administra el servidor.',
        '«Bloquear a…» para dejar de recibir avisos de una persona; sus comentarios se muestran ocultos. Se deshace en «Personas bloqueadas».',
        'Las licencias de las bibliotecas que usa Aediles están en Preferencias, en «Licencias de terceros».',
      ],
      en: [
        'Before you start you accept the terms of use, which you can read along with the privacy policy in Preferences.',
        '“Report…” on cards, comments, attachments, boards and people: it goes to the server administrator.',
        '“Block…” to stop getting notifications from a person; their comments are shown hidden. Undo it under “Blocked people”.',
        'The licences of the libraries Aediles uses are in Preferences, under “Third-party licences”.',
      ],
    },
  },
  {
    version: '0.14.0',
    date: '2026-12-24',
    title: { es: 'Permisos más claros', en: 'Clearer permissions' },
    notes: {
      es: [
        'Al quitar a alguien de un espacio de trabajo pierde también el acceso a todos sus tableros, y se pide confirmación antes.',
        'Exportar un tablero es solo de sus miembros y administradores.',
      ],
      en: [
        'Removing someone from a workspace also removes their access to all its boards, and asks for confirmation first.',
        'Only members and admins of a board can export it.',
      ],
    },
  },
  {
    version: '0.13.0',
    date: '2026-12-24',
    title: { es: 'Más segura y fiable', en: 'Safer and more reliable' },
    notes: {
      es: [
        'Al cerrar la sesión desde otro dispositivo, esta pestaña deja de enseñar tus tableros.',
        'Los cambios hechos sin conexión ya no se atascan, y el navegador avisa si cierras con cambios sin enviar.',
        'Pasar de una tarjeta a otra ya no mezcla sus adjuntos y comentarios, y las listas plegadas vuelven a cargar todas sus tarjetas al desplegarlas.',
      ],
      en: [
        'When you sign out from another device, this tab stops showing your boards.',
        'Changes made offline no longer get stuck, and the browser warns you if you close with unsent changes.',
        'Going from one card to another no longer mixes their attachments and comments, and collapsed lists load all their cards again when expanded.',
      ],
    },
  },
  {
    version: '0.12.0',
    date: '2026-12-22',
    title: { es: 'Comunicados del servidor', en: 'Server announcements' },
    notes: {
      es: ['Los comunicados de quien administra el servidor, por ejemplo antes de un mantenimiento, llegan como aviso y se leen enteros en la lista.'],
      en: ['Announcements from whoever runs the server, for example before maintenance, arrive as a notification you can read in full in the list.'],
    },
  },
  {
    version: '0.11.0',
    date: '2026-12-22',
    title: { es: 'Invitaciones y dependencias', en: 'Invitations and dependencies' },
    notes: {
      es: [
        'Las invitaciones a un tablero o a un espacio de trabajo llegan también como aviso, y se aceptan o se rechazan desde él.',
        'Invita a alguien por su nombre de usuario de Aediles (@usuario), además de por correo. Quien ya es del espacio de trabajo entra en el tablero al momento.',
        'Al añadir una dependencia, las tarjetas se filtran por tablero: todos, este u otro concreto.',
      ],
      en: [
        'Invitations to a board or a workspace now arrive as a notification too, and you can accept or decline them from it.',
        'Invite someone by their Aediles username (@username), as well as by email. People already in the workspace join the board right away.',
        'When adding a dependency, filter the cards by board: all of them, this one or another one.',
      ],
    },
  },
  {
    version: '0.10.0',
    date: '2026-12-20',
    title: { es: 'Texto subrayado y conector', en: 'Underlined text and connector' },
    notes: {
      es: [
        'Las descripciones y los comentarios muestran el texto subrayado que se escribe en el escritorio y en Android.',
        'El conector para Claude y otros asistentes ve y añade adjuntos, pone imágenes en las descripciones y enlaza tarjetas que dependen de otras.',
      ],
      en: [
        'Descriptions and comments show the underlined text written on the desktop and Android apps.',
        'The connector for Claude and other assistants can view and add attachments, put images in descriptions and link cards that depend on others.',
      ],
    },
  },
  {
    version: '0.9.1',
    date: '2026-12-18',
    title: { es: 'Accesibilidad y pulido', en: 'Accessibility and polish' },
    notes: {
      es: [
        'Los lectores de pantalla leen el nombre completo de cada tarjeta, el progreso de las checklists y los diálogos que faltaban.',
        'El foco vuelve a su sitio al cerrar un diálogo.',
        'Etiquetas con mejor contraste en el modo oscuro.',
        'El filtro «Vencidas» y los colores de vencimiento se actualizan solos con el paso del tiempo.',
        'Textos que ya no se cortan en inglés ni en el móvil.',
      ],
      en: [
        'Screen readers read the full name of each card, checklist progress and the dialogs that were missing.',
        'Focus goes back where it was when a dialog closes.',
        'Better label contrast in dark mode.',
        'The «Overdue» filter and due date colours update on their own as time goes by.',
        'Text no longer gets cut off in English or on mobile.',
      ],
    },
  },
  {
    version: '0.9.0',
    date: '2026-12-18',
    title: { es: 'Tarjetas', en: 'Cards' },
    notes: {
      es: [
        'Posponer el vencimiento a mañana, al lunes o una semana, desde la tarjeta y el planificador.',
        'Recordatorios personales: «Recuérdamelo» avisa solo a ti, sin cambiar el vencimiento.',
        'Completar o posponer un día desde los avisos de vencimiento y de recordatorio.',
        'Historial de la descripción: ver las versiones anteriores, compararlas y restaurarlas.',
        'Comentarios en hilo, un comentario fijado arriba y borradores que se recuperan al volver.',
        'Imágenes adjuntas dentro de la descripción y de los comentarios: pega o suelta una imagen.',
      ],
      en: [
        'Snooze the due date to tomorrow, to Monday or by a week, from the card and the planner.',
        'Personal reminders: «Remind me» notifies only you, without changing the due date.',
        'Complete or snooze for a day from due date and reminder notifications.',
        'Description history: see earlier versions, compare them and restore them.',
        'Threaded comments, a comment pinned on top and drafts that come back when you return.',
        'Attached images inside descriptions and comments: paste or drop an image.',
      ],
    },
  },
  {
    version: '0.8.0',
    date: '2026-12-17',
    title: { es: 'Plantillas y entrada', en: 'Templates and getting started' },
    notes: {
      es: [
        'Plantillas incluidas al crear un tablero: Kanban, proyecto de software, planificación semanal, lanzamiento, viaje y lecturas.',
        'Los tableros que son plantillas tienen su propia sección «Plantillas» en cada espacio de trabajo y ya no se mezclan con los demás.',
        'Importar la exportación JSON de Aediles y hojas de cálculo en CSV, además de Trello.',
        'Atajos de teclado: pulsa ? para verlos. Con b se cambia de tablero y con n se escribe una tarjeta nueva.',
        'Esta página de novedades.',
        'Las cuentas nuevas empiezan con un tablero «Empieza aquí» que explica Aediles.',
      ],
      en: [
        'Built-in templates when creating a board: Kanban, software project, weekly planning, launch, trip and reading list.',
        'Boards used as templates have their own «Templates» section in each workspace and no longer mix with the rest.',
        'Import Aediles JSON exports and CSV spreadsheets, as well as Trello.',
        'Keyboard shortcuts: press ? to see them. b switches boards and n writes a new card.',
        'This what’s new page.',
        'New accounts start with a «Start here» board that explains Aediles.',
      ],
    },
  },
  {
    version: '0.7.0',
    date: '2026-12-17',
    title: { es: 'Tableros y listas', en: 'Boards and lists' },
    notes: {
      es: [
        'Filtro del tablero con la sintaxis de la búsqueda y accesos rápidos («Lo mío», «Vencidas», etiquetas).',
        'Menú de la lista: ordenar las tarjetas, moverlas o archivarlas todas, copiar la lista y plegarla.',
        'Límite de tarjetas por lista, con aviso al superarlo.',
        'Papelera de tarjetas: restaurar las tarjetas borradas.',
        'Suma de un campo de número en la cabecera de cada lista y en las estadísticas.',
      ],
      en: [
        'Board filter with the search syntax and quick filters («Mine», «Overdue», labels).',
        'List menu: sort the cards, move or archive all of them, copy the list and collapse it.',
        'Card limit per list, with a warning when it is exceeded.',
        'Card trash: restore deleted cards.',
        'Add up a number field in the header of each list and in the statistics.',
      ],
    },
  },
  {
    version: '0.6.0',
    date: '2026-12-17',
    title: { es: 'Portadas con imagen', en: 'Image covers' },
    notes: {
      es: [
        'La primera imagen que se adjunta a una tarjeta pasa a ser su portada, como en Trello.',
        'La portada se ve encima del título o de fondo de toda la tarjeta.',
        '«Usar como portada» y «Quitar la portada» en cada imagen adjunta.',
      ],
      en: [
        'The first image attached to a card becomes its cover, as in Trello.',
        'The cover shows above the title or as the background of the whole card.',
        '«Use as cover» and «Remove cover» on each attached image.',
      ],
    },
  },
  {
    version: '0.5.0',
    date: '2026-12-17',
    title: { es: 'Dependencias, estadísticas y tabla', en: 'Dependencies, statistics and table' },
    notes: {
      es: [
        'Dependencias entre tarjetas: «Bloqueada por» y «Bloquea a», con candado en las bloqueadas.',
        'Estadísticas del tablero con gráficos por lista, etiqueta y persona, y la evolución semanal.',
        'Vista de tabla de un tablero o de un espacio de trabajo, con orden, filtro y acciones en bloque.',
        'Arreglado: una segunda edición sin conexión de la misma tarjeta fallaba, y «Deshacer» no se veía en los avisos.',
      ],
      en: [
        'Dependencies between cards: «Blocked by» and «Blocks», with a padlock on blocked cards.',
        'Board statistics with charts by list, label and person, and the weekly trend.',
        'Table view of a board or a workspace, with sorting, filtering and bulk actions.',
        'Fixed: a second offline edit of the same card failed, and «Undo» was not visible in notifications.',
      ],
    },
  },
  {
    version: '0.4.0',
    date: '2026-12-16',
    title: { es: 'Búsqueda y números de tarjeta', en: 'Search and card numbers' },
    notes: {
      es: [
        'Números de tarjeta (#42) para encontrarlas y enlazarlas.',
        'Búsqueda con filtros (etiqueta:, miembro:, vence:…) y búsquedas guardadas.',
        'Botones de automatización en las tarjetas y en el tablero.',
        'Quién está viendo el tablero y quién edita una tarjeta.',
        'Galería de fondos ilustrados y opción de teñir la interfaz con el fondo del tablero.',
      ],
      en: [
        'Card numbers (#42) to find and link cards.',
        'Search with filters (label:, member:, due:…) and saved searches.',
        'Automation buttons on cards and boards.',
        'See who is viewing the board and who is editing a card.',
        'Gallery of illustrated backgrounds and an option to tint the interface with the board background.',
      ],
    },
  },
  {
    version: '0.3.0',
    date: '2026-12-16',
    title: { es: 'Papelera y exportar', en: 'Trash and export' },
    notes: {
      es: [
        'Papelera de tableros: los borrados se pueden restaurar durante 90 días.',
        'Exportar un tablero en JSON o en CSV.',
        '«Convertir en tarjeta» en los elementos de checklist.',
        'Las sesiones del asistente (MCP) se ven en Preferencias, y también la versión del servidor.',
      ],
      en: [
        'Board trash: deleted boards can be restored for 90 days.',
        'Export a board as JSON or CSV.',
        '«Convert to card» on checklist items.',
        'Assistant (MCP) sessions show in Preferences, and so does the server version.',
      ],
    },
  },
  {
    version: '0.2.0',
    date: '2026-12-16',
    title: { es: 'Fondos de tablero', en: 'Board backgrounds' },
    notes: {
      es: [
        'Fondos de tablero de cualquier color o con una imagen propia.',
        'La importación de Trello se sube comprimida y avisa claramente si el fichero es demasiado grande.',
        'Texto oscuro en la cabecera de los tableros con fondo claro.',
      ],
      en: [
        'Board backgrounds in any colour or with your own image.',
        'Trello imports are uploaded compressed, with a clear message when the file is too large.',
        'Dark text in the header of boards with a light background.',
      ],
    },
  },
  {
    version: '0.1.0',
    date: '2026-12-07',
    title: { es: 'Primera versión', en: 'First release' },
    notes: {
      es: [
        'Espacios de trabajo, tableros, listas y tarjetas con etiquetas, checklists, fechas, miembros, adjuntos y comentarios.',
        'Bandeja de entrada personal y planificador con las tarjetas con fecha.',
        'Campos personalizados, plantillas de tarjeta y de tablero, y tarjetas espejo.',
        'Importar tableros de Trello y automatizaciones.',
        'Cambios en tiempo real y avisos.',
      ],
      en: [
        'Workspaces, boards, lists and cards with labels, checklists, dates, members, attachments and comments.',
        'Personal inbox and a planner with the dated cards.',
        'Custom fields, card and board templates, and mirror cards.',
        'Trello board import and automations.',
        'Real-time changes and notifications.',
      ],
    },
  },
]

/** Compara versiones X.Y.Z (negativo si `a` es anterior). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/** Las versiones publicadas hasta la de esta compilación, la más reciente primero. */
export function releasesUpTo(version: string = APP_VERSION): Release[] {
  return RELEASES.filter((r) => compareVersions(r.version, version) <= 0).sort((a, b) => compareVersions(b.version, a.version))
}

/** Textos en el idioma de la interfaz (o en español). */
export function releaseText<T>(value: Record<ReleaseLocale, T>, locale: string): T {
  return locale.startsWith('en') ? value.en : value.es
}
