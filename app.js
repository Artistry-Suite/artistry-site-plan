/* Artistry Site Plan — app shell: start screen, setup, folders, client list, save & export. */
(function () {
  "use strict";
  var APP_VERSION = "v1.2";
  var SETTINGS_KEY = "asp-settings", SUITE_CONN_KEY = "artistry-suite-connection", CLIENTS_KEY = "asp-clients", QUEUE_KEY = "asp-sheet-queue";
  var APP_NAME_FOR_SHEET = "Site Plan";
  var FOLDERS = ["driveways", "patios", "pooldecks", "walkways", "other"];
  var JOB_FOLDER = { driveway: "driveways", patio: "patios", "pool deck": "pooldecks", walkway: "walkways", other: "other" };
  var FOLDER_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>';
  var TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
  var PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
  var G = window.SPGeom, S = window.SPScene, X = window.SPExport, DB = window.SPStore, ED = window.SPEditor;

  var UI = {
    en: {
      home: "Home", hub: "Hub", muteAria: "Mute sounds", unmuteAria: "Turn sounds on",
      newPlan: "New Site Plan", folders: "Folders", settings: "Settings", allFolders: "All folders",
      clientTitle: "Client", pickClient: "Pick client from list", pickSearchPh: "Search by name or street", close: "Close",
      clientName: "Client Name", clientPh: "e.g. John Smith", street: "Street", streetPh: "e.g. 123 Green Ave",
      streetHint: "Number and street only. This is what goes in the file name.", city: "City", cityPh: "e.g. Palm Beach Gardens",
      state: "State", zip: "Zip", zipPh: "e.g. 33410", phone: "Phone", phonePh: "e.g. (561) 555-1234", clientEmail: "Email", emailPh: "e.g. jane@email.com",
      contactHint: "Fill in whatever you have. Missing info is added to that client's row when you save.",
      scopeTitle: "Job Setup", action: "Action", install: "Install", replace: "Replace", expand: "Expand", overlay: "Overlay",
      jobType: "Job Type", driveway: "Driveway", patio: "Patio", poolDeck: "Pool Deck", walkway: "Walkway", other: "Other", typeIt: "Type it",
      existing: "Existing Material", none: "None", asphalt: "Asphalt", concrete: "Concrete", pavers: "Pavers", travertine: "Travertine", marble: "Marble",
      porcelain: "Porcelain", gravel: "Gravel", shellrock: "Shellrock", grass: "Grass", dirt: "Dirt", newMat: "New Material",
      calloutText: "Callout text", rebuild: "Rebuild from picks", addArea: "Add measured area (approx. sq ft)",
      sentenceHint: "The sentence writes itself from your picks. Edit it any time. Each shape can have its own callout too.",
      surveyTitle: "Survey", importSurvey: "Import Survey (PDF or Photo)", replaceSurvey: "Replace Survey", pickPage: "Pick the page", openEditor: "Open Plan Editor",
      needSurvey: "Import the survey first (PDF or photo).", pageN: "Page {n}", pagesN: "{n} pages", pdfPage: "PDF · page {p} of {n}", photo: "Photo",
      language: "Language", languageD: "Changes the app's buttons and menus. Site plans stay in English.", appearance: "Appearance", dark: "Dark", light: "Light",
      sound: "Sound", on: "On", off: "Off", units: "Lengths", unitsD: "How side lengths are written on the plan.", labelSize: "Label size", small: "Small", medium: "Medium", large: "Large",
      badgeDefault: "Brand badge on new plans", storage: "Storage", storageInfo: "{n} saved on this device · {mb} MB used. Plans stay on this device only.",
      sheetTitle: "Client list connection", sheetD: "Lets you pick clients from your Artistry Suite Data sheet.", sheetShared: "Shared with other Artistry apps on this device",
      sheetUrl: "Connection URL", sheetKey: "Private key", sheetKeyPh: "Paste your key", testConn: "Test connection", testing: "Testing…", testNeed: "Enter the URL and key first.",
      testOk: "Connected. Found {n} clients.", testBadKey: "The URL answered but rejected the key. Check the key.", testFail: "Could not connect. Check the URL, the internet, and that the script is deployed for Anyone.",
      pickNeedSetup: "Connect your client list in Settings first.", goSettings: "Open Settings", pickLoading: "Loading clients…", pickFresh: "{n} clients · newest first",
      pickCached: "Offline: showing {n} clients saved {when}.", pickFailNoCache: "Could not connect and no saved list on this device yet.", pickNone: "No match.", pickEmpty: "No clients yet.", picked: "Filled in {name}",
      backSetup: "Back to setup", undo: "Undo", redo: "Redo", saveShort: "Save", exportShort: "Export", untitled: "New plan",
      tSelect: "Select", tCalibrate: "Calibrate", tLine: "Line", tShape: "Shape", tCutout: "Cutout", tAggregate: "Total", tSetback: "Setback", tCallout: "Callout", tCheck: "Check", tDelete: "Delete",
      tArc: "Curve", tAngle: "Angle lock", tTotalsOnly: "Totals only", tNorth: "North", tSummary: "Summary", tBadge: "Badge", tFit: "Fit",
      undoPoint: "Undo point", finish: "Finish", closeShape: "Close shape", aggDone: "Add total", cancel: "Cancel",
      calibrated: "Scale set", notCalibrated: "Scale not set", needScale: "Set the scale first. Tap two points on a line you know.",
      startCal: "First, set the scale: tap both ends of a line you know (like the 100' property line).",
      calTitle: "Set the scale", calTwoHint: "How long is the line you just marked? Example: 100 or 52' 6\"", calPresetHint: "Use the scale printed on the survey (uses the PDF's real page size).",
      feet: "feet", setScale: "Set scale", usePrinted: "Use printed scale", useTwoPoint: "Use two points", calBad: "Type a length, like 100 or 52' 6\"", calParsed: "= {ft} ft",
      calDone: "Scale set. Check it: tap both ends of another known line.", calTapSecond: "Tap the other end",
      checkMeasures: "Measures {len}", hNoScale: "Set the scale first: tap Calibrate.",
      hCal1: "Calibrate: tap one end of a line you know the length of.", hCal2: "Now tap the other end.",
      hCheck1: "Check: tap one end of another known line to verify the scale.", hCheck2: "Tap the other end.",
      hLine1: "Line: tap the start point. It snaps to existing points.", hLine2: "Tap the end point. Shift or Angle lock keeps it square.",
      hShape1: "Shape: tap each corner. Tap Curve for arcs.", hShape2: "Keep tapping corners.", hShape3: "Tap the first point (or Close shape) to finish the area.",
      hArcMid: "Curve: tap a point the curve passes through.", hArcEnd: "Curve: tap where the curve ends.",
      hCut1: "Cutout: trace a planter, pool or island inside a shape.", hCut2: "Keep tapping. Tap the first point to close the cutout.",
      hAgg: "Total: tap the sides to add together, then Add total.", hSet1: "Setback: tap the edge of a shape.", hSet2: "Now tap the property line.",
      hCall1: "Callout: tap where the arrow should point.", hCall2: "Now tap where the text goes.", hDel: "Delete: tap a point, side, shape, or label.",
      hSelectMouse: "Drag points to adjust · wheel to zoom · drag to pan · arrow keys nudge.", hSelectTouch: "Drag points to adjust · pinch to zoom · two fingers to pan.",
      cutNoHost: "Draw the cutout inside a closed shape.", cutAdded: "Cutout removed from {name}", closedArea: "{name} closed into an area",
      aggMiss: "Tap right on a side of a shape.", setNeedEdge: "Tap right on the edge of a shape first.", delMiss: "Nothing there to delete.",
      pName: "Name", linft: "lin ft", pCutouts: "{n} cutout(s) subtracted", pColor: "Color", custom: "Custom", pFill: "Fill",
      c_pavers: "Pavers", c_travertine: "Travertine", c_remove: "Existing (remove)", c_green: "Green", c_orange: "Orange", c_marble: "Brown",
      pJob: "Job type for this shape", useSetup: "Same as setup", pCallout: "Callout for this shape", placeCallout: "Place callout", delPoint: "Delete point",
      straighten: "Straighten curves", pShapeHint: "Drag a diamond to curve a side. Tap a diamond to add a point.", delShape: "Delete shape", delete: "Delete",
      measured: "Measured", typeValue: "Type a value instead", typeValuePh: "e.g. 2.5", setbackHint: "Leave blank to use the measured distance.",
      segN: "{n} sides", aggName: "Label (optional)", aggNamePh: "e.g. Street to garage", rotate: "Rotate", northHint: "Drag the arrow to move it. Drag the round handle to rotate.", hide: "Hide",
      summaryHint: "Drag the box anywhere on the sheet.", badgeHint: "Drag the badge anywhere on the sheet.", resetPos: "Reset position", sideLabel: "Side length", segLabelHint: "Drag the label to move it.",
      pcWidth: "Box width", pcAuto: "Auto", pcWidthHint: "Drag the round grips on the sides of the box, or use the slider. The text wraps to fit.",
      pcSize: "Text size", pcSmaller: "Smaller text", pcBigger: "Bigger text", pcColor: "Text color", pcBox: "Box", pcWhite: "White", pcDark: "Dark", pcClear: "Clear", pcAlign: "Text align", pcCenter: "Center", pcLeft: "Left",
      cc_black: "Black", cc_white: "White", cc_red: "Red", cc_blue: "Blue", cc_green: "Green",
      sbLabelHint: "Drag the length label anywhere. A thin line will connect it to the arrows.", sbResetLabel: "Reset label position",
      sbEndHint: "Drag the orange end point to aim the setback. The black dot stays pinned where you tapped.", sbRotate: "Rotate label", sbResetAngle: "Reset angle", sbRotHint: "Or drag the round turn-handle above the label. Hold Shift for 15° steps.", sbOutline: "Box outline", sbNoOutline: "No outline",
      cardDraw: "Drawing", cardOpts: "Options", cardStamps: "Stamps",
      exportTitle: "Export", format: "Format", exportBtn: "Create & Share", share: "Share", download: "Download", fileName: "File name: {name}",
      buildingPdf: "Building PDF…", buildingJpeg: "Building JPG…", exported: "Created {name}", exportFailed: "Export failed. Try again.", noScaleExport: "Heads up: the scale is not set, so no measurements are on this export.",
      saveTitle: "Save Site Plan", planName: "Plan name", saveTo: "Save to folder", saved: "Saved to {folder}", saveFailed: "Could not save. Storage may be full.",
      f_driveways: "Driveways", f_patios: "Patios", f_pooldecks: "Pool Decks", f_walkways: "Walkways", f_other: "Other",
      count0: "No plans", count1: "1 plan", countN: "{n} plans", open: "Open", rename: "Rename", renamePrompt: "New name", confirmDelete: "Delete \"{name}\"? This can't be undone.",
      deleted: "Deleted", emptyFolder: "No plans here yet.", leaveUnsaved: "Leave this plan without saving?", working: "Working…", loadFailed: "Could not open that file.",
      savedSheet: "Client list updated", syncPending: "Updating client list…", willSync: "Offline. The client list will update when you're back online.",
      editingBanner: "Editing: {name}", updateReady: "New version ready, tap to update"
    },
    es: {
      home: "Inicio", hub: "Central", muteAria: "Silenciar sonidos", unmuteAria: "Activar sonidos",
      newPlan: "Nuevo Plano", folders: "Carpetas", settings: "Configuración", allFolders: "Todas las carpetas",
      clientTitle: "Cliente", pickClient: "Elegir cliente de la lista", pickSearchPh: "Buscar por nombre o calle", close: "Cerrar",
      clientName: "Nombre del cliente", clientPh: "ej. John Smith", street: "Calle", streetPh: "ej. 123 Green Ave",
      streetHint: "Solo número y calle. Esto va en el nombre del archivo.", city: "Ciudad", cityPh: "ej. Palm Beach Gardens",
      state: "Estado", zip: "Código postal", zipPh: "ej. 33410", phone: "Teléfono", phonePh: "ej. (561) 555-1234", clientEmail: "Correo", emailPh: "ej. jane@email.com",
      contactHint: "Llene lo que tenga. La información que falte se agrega a la fila del cliente al guardar.",
      scopeTitle: "Datos del trabajo", action: "Acción", install: "Instalar", replace: "Reemplazar", expand: "Ampliar", overlay: "Sobreponer",
      jobType: "Tipo de trabajo", driveway: "Entrada", patio: "Patio", poolDeck: "Deck de piscina", walkway: "Caminería", other: "Otro", typeIt: "Escríbalo",
      existing: "Material existente", none: "Ninguno", asphalt: "Asfalto", concrete: "Concreto", pavers: "Adoquines", travertine: "Travertino", marble: "Mármol",
      porcelain: "Porcelanato", gravel: "Grava", shellrock: "Shellrock", grass: "Césped", dirt: "Tierra", newMat: "Material nuevo",
      calloutText: "Texto de la nota", rebuild: "Rehacer con las opciones", addArea: "Agregar área medida (aprox. pies²)",
      sentenceHint: "La frase se escribe sola (en inglés, para permisos). Puede editarla. Cada figura puede tener su propia nota.",
      surveyTitle: "Survey", importSurvey: "Importar survey (PDF o foto)", replaceSurvey: "Cambiar survey", pickPage: "Elija la página", openEditor: "Abrir editor del plano",
      needSurvey: "Primero importe el survey (PDF o foto).", pageN: "Página {n}", pagesN: "{n} páginas", pdfPage: "PDF · página {p} de {n}", photo: "Foto",
      language: "Idioma", languageD: "Cambia los botones y menús. Los planos quedan en inglés.", appearance: "Apariencia", dark: "Oscuro", light: "Claro",
      sound: "Sonido", on: "Sí", off: "No", units: "Medidas", unitsD: "Cómo se escriben los largos en el plano.", labelSize: "Tamaño de etiquetas", small: "Pequeño", medium: "Mediano", large: "Grande",
      badgeDefault: "Sello de marca en planos nuevos", storage: "Almacenamiento", storageInfo: "{n} guardados en este dispositivo · {mb} MB usados. Los planos quedan solo en este dispositivo.",
      sheetTitle: "Conexión de lista de clientes", sheetD: "Permite elegir clientes de su hoja Artistry Suite Data.", sheetShared: "Compartido con otras apps de Artistry en este dispositivo",
      sheetUrl: "URL de conexión", sheetKey: "Clave privada", sheetKeyPh: "Pegue su clave", testConn: "Probar conexión", testing: "Probando…", testNeed: "Primero ingrese la URL y la clave.",
      testOk: "Conectado. Se encontraron {n} clientes.", testBadKey: "La URL respondió pero rechazó la clave. Revise la clave.", testFail: "No se pudo conectar. Revise la URL, el internet y que el script esté publicado para Cualquiera.",
      pickNeedSetup: "Primero conecte su lista de clientes en Configuración.", goSettings: "Abrir Configuración", pickLoading: "Cargando clientes…", pickFresh: "{n} clientes · más nuevos primero",
      pickCached: "Sin conexión: {n} clientes guardados {when}.", pickFailNoCache: "No se pudo conectar y todavía no hay lista guardada en este dispositivo.", pickNone: "Sin resultados.", pickEmpty: "Todavía no hay clientes.", picked: "Se llenó {name}",
      backSetup: "Volver a datos", undo: "Deshacer", redo: "Rehacer", saveShort: "Guardar", exportShort: "Exportar", untitled: "Plano nuevo",
      tSelect: "Elegir", tCalibrate: "Escala", tLine: "Línea", tShape: "Figura", tCutout: "Recorte", tAggregate: "Total", tSetback: "Retiro", tCallout: "Nota", tCheck: "Verificar", tDelete: "Borrar",
      tArc: "Curva", tAngle: "Ángulo fijo", tTotalsOnly: "Solo totales", tNorth: "Norte", tSummary: "Resumen", tBadge: "Sello", tFit: "Ajustar",
      undoPoint: "Quitar punto", finish: "Terminar", closeShape: "Cerrar figura", aggDone: "Agregar total", cancel: "Cancelar",
      calibrated: "Escala lista", notCalibrated: "Sin escala", needScale: "Primero ponga la escala. Toque dos puntos de una línea conocida.",
      startCal: "Primero, la escala: toque ambos extremos de una línea conocida (como el lindero de 100').",
      calTitle: "Poner la escala", calTwoHint: "¿Cuánto mide la línea que marcó? Ejemplo: 100 o 52' 6\"", calPresetHint: "Use la escala impresa en el survey (usa el tamaño real de la página del PDF).",
      feet: "pies", setScale: "Poner escala", usePrinted: "Usar escala impresa", useTwoPoint: "Usar dos puntos", calBad: "Escriba un largo, como 100 o 52' 6\"", calParsed: "= {ft} pies",
      calDone: "Escala lista. Verifique: toque ambos extremos de otra línea conocida.", calTapSecond: "Toque el otro extremo",
      checkMeasures: "Mide {len}", hNoScale: "Primero ponga la escala: toque Escala.",
      hCal1: "Escala: toque un extremo de una línea de largo conocido.", hCal2: "Ahora toque el otro extremo.",
      hCheck1: "Verificar: toque un extremo de otra línea conocida.", hCheck2: "Toque el otro extremo.",
      hLine1: "Línea: toque el punto inicial. Se pega a puntos existentes.", hLine2: "Toque el punto final. Shift o Ángulo fijo la mantiene recta.",
      hShape1: "Figura: toque cada esquina. Toque Curva para arcos.", hShape2: "Siga tocando esquinas.", hShape3: "Toque el primer punto (o Cerrar figura) para terminar el área.",
      hArcMid: "Curva: toque un punto por donde pasa la curva.", hArcEnd: "Curva: toque donde termina la curva.",
      hCut1: "Recorte: marque una jardinera, piscina o isla dentro de una figura.", hCut2: "Siga tocando. Toque el primer punto para cerrar.",
      hAgg: "Total: toque los lados a sumar y luego Agregar total.", hSet1: "Retiro: toque el borde de una figura.", hSet2: "Ahora toque el lindero.",
      hCall1: "Nota: toque donde apunta la flecha.", hCall2: "Ahora toque donde va el texto.", hDel: "Borrar: toque un punto, lado, figura o etiqueta.",
      hSelectMouse: "Arrastre puntos · rueda para zoom · arrastre para mover · flechas para ajustar.", hSelectTouch: "Arrastre puntos · pellizque para zoom · dos dedos para mover.",
      cutNoHost: "Dibuje el recorte dentro de una figura cerrada.", cutAdded: "Recorte restado de {name}", closedArea: "{name} se cerró como área",
      aggMiss: "Toque justo sobre un lado de una figura.", setNeedEdge: "Primero toque justo el borde de una figura.", delMiss: "No hay nada que borrar ahí.",
      pName: "Nombre", linft: "pies lineales", pCutouts: "{n} recorte(s) restados", pColor: "Color", custom: "Otro", pFill: "Relleno",
      c_pavers: "Adoquines", c_travertine: "Travertino", c_remove: "Existente (quitar)", c_green: "Verde", c_orange: "Naranja", c_marble: "Marrón",
      pJob: "Tipo de trabajo de esta figura", useSetup: "Igual que los datos", pCallout: "Nota de esta figura", placeCallout: "Poner nota", delPoint: "Borrar punto",
      straighten: "Enderezar curvas", pShapeHint: "Arrastre un rombo para curvar un lado. Toque un rombo para agregar un punto.", delShape: "Borrar figura", delete: "Borrar",
      measured: "Medido", typeValue: "Escribir un valor", typeValuePh: "ej. 2.5", setbackHint: "Déjelo vacío para usar la distancia medida.",
      segN: "{n} lados", aggName: "Etiqueta (opcional)", aggNamePh: "ej. Calle al garaje", rotate: "Girar", northHint: "Arrastre la flecha para moverla. Arrastre el círculo para girarla.", hide: "Ocultar",
      summaryHint: "Arrastre el cuadro a cualquier parte.", badgeHint: "Arrastre el sello a cualquier parte.", resetPos: "Volver a su lugar", sideLabel: "Largo del lado", segLabelHint: "Arrastre la etiqueta para moverla.",
      pcWidth: "Ancho del cuadro", pcAuto: "Auto", pcWidthHint: "Arrastre los puntos redondos a los lados del cuadro, o use la barra. El texto se ajusta solo.",
      pcSize: "Tamaño del texto", pcSmaller: "Texto más pequeño", pcBigger: "Texto más grande", pcColor: "Color del texto", pcBox: "Cuadro", pcWhite: "Blanco", pcDark: "Oscuro", pcClear: "Sin fondo", pcAlign: "Alineación", pcCenter: "Centro", pcLeft: "Izquierda",
      cc_black: "Negro", cc_white: "Blanco", cc_red: "Rojo", cc_blue: "Azul", cc_green: "Verde",
      sbLabelHint: "Arrastre la etiqueta de la medida a donde quiera. Una línea fina la une con las flechas.", sbResetLabel: "Volver la etiqueta a su lugar",
      sbEndHint: "Arrastre el punto naranja para apuntar el retiro. El punto negro queda fijo donde tocó.", sbRotate: "Girar etiqueta", sbResetAngle: "Quitar giro", sbRotHint: "O arrastre la manija redonda arriba de la etiqueta. Con Shift gira de 15° en 15°.", sbOutline: "Borde del cuadro", sbNoOutline: "Sin borde",
      cardDraw: "Dibujo", cardOpts: "Opciones", cardStamps: "Sellos",
      exportTitle: "Exportar", format: "Formato", exportBtn: "Crear y compartir", share: "Compartir", download: "Descargar", fileName: "Archivo: {name}",
      buildingPdf: "Creando PDF…", buildingJpeg: "Creando JPG…", exported: "Se creó {name}", exportFailed: "No se pudo exportar. Intente otra vez.", noScaleExport: "Ojo: no hay escala, así que no hay medidas en este archivo.",
      saveTitle: "Guardar plano", planName: "Nombre del plano", saveTo: "Guardar en carpeta", saved: "Guardado en {folder}", saveFailed: "No se pudo guardar. El almacenamiento puede estar lleno.",
      f_driveways: "Entradas", f_patios: "Patios", f_pooldecks: "Decks de piscina", f_walkways: "Caminerías", f_other: "Otros",
      count0: "Sin planos", count1: "1 plano", countN: "{n} planos", open: "Abrir", rename: "Renombrar", renamePrompt: "Nuevo nombre", confirmDelete: "¿Borrar \"{name}\"? No se puede deshacer.",
      deleted: "Borrado", emptyFolder: "Todavía no hay planos aquí.", leaveUnsaved: "¿Salir de este plano sin guardar?", working: "Trabajando…", loadFailed: "No se pudo abrir ese archivo.",
      savedSheet: "Lista de clientes actualizada", syncPending: "Actualizando lista de clientes…", willSync: "Sin conexión. La lista se actualizará cuando vuelva el internet.",
      editingBanner: "Editando: {name}", updateReady: "Nueva versión lista, toque para actualizar"
    }
  };

  function fmt(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; }); }
  var settings = { lang: "en", theme: "dark", sound: "on", units: "ftin", labelSize: "m", badge: "on", sheetUrl: "", sheetKey: "" };
  try { var ss = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null"); if (ss && typeof ss === "object") for (var k in settings) if (ss[k]) settings[k] = ss[k]; } catch (e) {}
  function readSharedConnection() {
    try { var c = JSON.parse(localStorage.getItem(SUITE_CONN_KEY) || "null"); if (c && typeof c === "object" && (c.url || c.key)) { settings.sheetUrl = String(c.url || ""); settings.sheetKey = String(c.key || ""); return true; } } catch (e) {}
    return false;
  }
  function writeSharedConnection() { try { localStorage.setItem(SUITE_CONN_KEY, JSON.stringify({ url: settings.sheetUrl || "", key: settings.sheetKey || "" })); } catch (e) {} }
  function saveSettings() {
    // the private key lives only in the shared suite key, never in this app's own settings
    var copy = {}; for (var k in settings) if (k !== "sheetUrl" && k !== "sheetKey") copy[k] = settings[k];
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(copy)); } catch (e) {}
  }
  readSharedConnection();
  function lookupText(key) { var tb = UI[settings.lang] || UI.en; if (tb[key] != null) return tb[key]; if (UI.en[key] != null) return UI.en[key]; return null; }
  function t(key, vars) { var v = lookupText(key); if (v == null) { var el = document.querySelector('[data-i18n="' + key + '"]'); v = el ? el.getAttribute("data-i18n-fb") : ""; } return fmt(v || "", vars); }
  var $ = function (id) { return document.getElementById(id); };
  function escapeHtml(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------------- sound (same as the other Artistry apps) ---------------- */
  var audioCtx = null, buffers = { click: null, coin: null }, soundsLoaded = false;
  function getCtx() { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; if (!audioCtx) audioCtx = new C(); return audioCtx; }
  function decode(ctx, data) { return new Promise(function (res, rej) { var done = false; function ok(b) { if (!done) { done = true; res(b); } } function no(e) { if (!done) { done = true; rej(e); } } try { var r = ctx.decodeAudioData(data, ok, no); if (r && r.then) r.then(ok, no); } catch (e) { no(e); } }); }
  function loadSounds() {
    if (soundsLoaded) return; soundsLoaded = true; var ctx = getCtx(); if (!ctx) return;
    ["click", "coin"].forEach(function (n) { fetch("./sounds/" + n + ".mp3").then(function (r) { return r.arrayBuffer(); }).then(function (d) { return decode(ctx, d); }).then(function (b) { buffers[n] = b; }).catch(function () {}); });
  }
  function muted() { return settings.sound === "off"; }
  function playSound(name) {
    if (muted()) return; var ctx = getCtx(); if (!ctx) return; if (ctx.state === "suspended") ctx.resume();
    var b = buffers[name]; if (!b) { loadSounds(); return; }
    var s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); try { s.start(0); } catch (e) {}
  }
  document.addEventListener("pointerdown", function () { loadSounds(); var c = getCtx(); if (c && c.state === "suspended") c.resume(); }, { once: true });
  document.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; var snd = b.getAttribute("data-sound"); if (snd === "none") return; playSound(snd || "click"); });
  var muteBtn = $("mute-btn");
  function updateMuteUi() { muteBtn.classList.toggle("is-muted", muted()); muteBtn.setAttribute("aria-pressed", muted() ? "true" : "false"); muteBtn.setAttribute("aria-label", muted() ? t("unmuteAria") : t("muteAria")); }
  muteBtn.addEventListener("click", function () { settings.sound = muted() ? "on" : "off"; saveSettings(); updateMuteUi(); renderSettings(); playSound("click"); });

  /* ---------------- toast / busy ---------------- */
  var toastTimer = null;
  function toast(msg, warn) { var el = $("toast"); el.textContent = msg; el.classList.toggle("warn", !!warn); el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3400); }
  function busy(on, msg) { $("busy").classList.toggle("hidden", !on); $("busy-text").textContent = msg || t("working"); }

  /* ---------------- navigation ---------------- */
  var startEl = $("start"), appEl = $("app");
  var views = { setup: $("view-setup"), folders: $("view-folders"), settings: $("view-settings") };
  var started = false, currentView = null;
  function showView(name, push) {
    if (ED.isOpen()) closeEditor();
    for (var v in views) views[v].classList.toggle("hidden", v !== name);
    currentView = name;
    if (name === "folders") renderFolders();
    if (name === "settings") renderSettings();
    if (name === "setup") renderSetup();
    window.scrollTo(0, 0);
    if (push !== false) { try { history.pushState({ view: name }, ""); } catch (e) {} }
  }
  function enterFromStart(name) {
    var first = !started; started = true;
    loadSounds(); playSound("click");
    showView(name);
    startEl.classList.toggle("quick", !first);
    document.body.classList.add("is-ready"); document.body.classList.remove("on-start");
    appEl.removeAttribute("aria-hidden"); startEl.setAttribute("aria-hidden", "true");
    startEl.classList.add("fade-out");
    setTimeout(function () { if (startEl.classList.contains("fade-out")) startEl.style.visibility = "hidden"; }, first ? 1500 : 500);
  }
  function goHome(fromPop) {
    if (ED.isOpen()) closeEditor();
    startEl.style.visibility = ""; startEl.classList.add("quick"); startEl.removeAttribute("aria-hidden");
    void startEl.offsetWidth;
    startEl.classList.remove("fade-out"); document.body.classList.add("on-start");
    appEl.setAttribute("aria-hidden", "true"); currentView = null;
    if (!fromPop) { try { history.pushState({ view: "start" }, ""); } catch (e) {} }
  }
  function unsavedOk() { return !(cur && cur.dirty) || confirm(t("leaveUnsaved")); }
  $("go-new").addEventListener("click", function () { newPlan(); enterFromStart("setup"); });
  $("go-folders").addEventListener("click", function () { openFolder = null; enterFromStart("folders"); });
  $("go-settings").addEventListener("click", function () { enterFromStart("settings"); });
  $("folders-new").addEventListener("click", function () { if (!unsavedOk()) return; newPlan(); showView("setup"); });
  $("home-btn").addEventListener("click", function () { if (currentView === "setup" && !unsavedOk()) return; goHome(false); });
  $("hub-btn").addEventListener("click", function () { setTimeout(function () { location.assign("https://artistry-suite.github.io/"); }, 80); });
  try { history.replaceState({ view: "start" }, ""); } catch (e) {}
  window.addEventListener("popstate", function (e) {
    var v = e.state && e.state.view; if (!started) return;
    if (!v || v === "start") goHome(true);
    else if (v === "editor") { if (cur && cur.src) openEditor(false); }
    else {
      if (!startEl.classList.contains("fade-out")) { startEl.classList.add("fade-out"); document.body.classList.remove("on-start"); appEl.removeAttribute("aria-hidden"); }
      showView(v, false);
    }
  });

  /* ---------------- current plan ---------------- */
  var cur = null; // { plan, src:{bytes,type,name}, dirty, saved }
  function uid() { return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function newPlan() {
    cur = {
      plan: {
        id: uid(), name: "", folder: "", folderManual: false, created: new Date().toISOString(), updated: null,
        client: { name: "", street: "", city: "", state: "", zip: "", phone: "", email: "" }, clientId: "", sheetSnapshot: null,
        setup: { action: "replace", job: "driveway", jobOther: "", existing: "concrete", existingOther: "", newmat: "pavers", newmatOther: "", sentence: "", sentenceEdited: false, addArea: true },
        source: null, scale: null, shapes: [], aggs: [], callouts: [], setbacks: [],
        north: { show: false, x: null, y: null, rot: 0 }, summary: { show: true, x: null, y: null }, badge: { show: settings.badge !== "off", x: null, y: null }, totalsOnly: false
      },
      src: null, dirty: false, saved: false
    };
    pickedClient = null; sheetBaseline = null;
  }
  newPlan();

  /* ---------------- setup view ---------------- */
  var F = { client: $("client"), street: $("street"), city: $("city"), state: $("state"), zip: $("zip"), phone: $("phone"), email: $("email"),
    action: $("action"), job: $("job"), jobOther: $("job-other"), existing: $("existing"), existingOther: $("existing-other"), newmat: $("newmat"), newmatOther: $("newmat-other"),
    sentence: $("sentence"), addArea: $("add-area") };
  var CLIENT_FIELDS = { client: "name", street: "street", city: "city", state: "state", zip: "zip", phone: "phone", email: "email" };
  function measuredArea(plan) { return plan.scale ? S.totals(plan).area : 0; }
  function autoSentence(plan) { var s = plan.setup; return S.sentence(s, s.addArea && measuredArea(plan) > 0 ? measuredArea(plan) : null); }
  function renderSetup() {
    var p = cur.plan;
    Object.keys(CLIENT_FIELDS).forEach(function (k) { if (document.activeElement !== F[k]) F[k].value = p.client[CLIENT_FIELDS[k]] || ""; });
    ["action", "job", "existing", "newmat"].forEach(function (k) { F[k].value = p.setup[k]; });
    F.jobOther.value = p.setup.jobOther || ""; F.existingOther.value = p.setup.existingOther || ""; F.newmatOther.value = p.setup.newmatOther || "";
    F.jobOther.classList.toggle("hidden", p.setup.job !== "other");
    F.existingOther.classList.toggle("hidden", p.setup.existing !== "other");
    F.newmatOther.classList.toggle("hidden", p.setup.newmat !== "other");
    F.addArea.checked = !!p.setup.addArea;
    if (document.activeElement !== F.sentence) F.sentence.value = p.setup.sentenceEdited ? p.setup.sentence : autoSentence(p);
    renderSource();
    var banner = $("editing-banner");
    if (cur.saved) { banner.textContent = t("editingBanner", { name: p.name || p.client.name || "" }); banner.classList.remove("hidden"); } else banner.classList.add("hidden");
    $("setup-warn").classList.add("hidden");
  }
  function markDirty() { if (cur) cur.dirty = true; }
  Object.keys(CLIENT_FIELDS).forEach(function (k) {
    F[k].addEventListener("input", function () {
      var v = F[k].value; if (k === "state") v = v.toUpperCase();
      cur.plan.client[CLIENT_FIELDS[k]] = v.trim(); markDirty();
    });
  });
  function onPick() {
    var s = cur.plan.setup;
    s.action = F.action.value; s.job = F.job.value; s.existing = F.existing.value; s.newmat = F.newmat.value;
    s.jobOther = F.jobOther.value; s.existingOther = F.existingOther.value; s.newmatOther = F.newmatOther.value; s.addArea = F.addArea.checked;
    if (!cur.plan.folderManual) cur.plan.folder = JOB_FOLDER[s.job] || "other";
    markDirty(); renderSetup();
  }
  ["action", "job", "existing", "newmat", "addArea"].forEach(function (k) { F[k].addEventListener("change", onPick); });
  ["jobOther", "existingOther", "newmatOther"].forEach(function (k) { F[k].addEventListener("input", onPick); });
  F.sentence.addEventListener("input", function () { cur.plan.setup.sentence = F.sentence.value; cur.plan.setup.sentenceEdited = true; markDirty(); });
  $("sentence-reset").addEventListener("click", function () { cur.plan.setup.sentence = ""; cur.plan.setup.sentenceEdited = false; markDirty(); renderSetup(); });

  /* ---------------- survey import ---------------- */
  var importPdf = null; // { doc, pages }
  function renderSource() {
    var p = cur.plan, info = $("source-info");
    $("import-btn").textContent = p.source ? t("replaceSurvey") : t("importSurvey");
    if (!p.source) { info.classList.add("hidden"); $("page-pick").classList.add("hidden"); return; }
    info.classList.remove("hidden");
    $("source-name").textContent = p.source.name || "";
    $("source-meta").textContent = p.source.kind === "pdf" ? t("pdfPage", { p: p.source.page, n: p.source.pageCount }) : t("photo");
    if (p.source.thumb) $("source-thumb").src = p.source.thumb;
  }
  $("import-btn").addEventListener("click", function () { $("import-file").value = ""; $("import-file").click(); });
  $("import-file").addEventListener("change", function () {
    var file = this.files && this.files[0]; if (!file) return;
    busy(true);
    file.arrayBuffer().then(function (buf) {
      var isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name);
      return isPdf ? importPdfFile(file, buf) : importImageFile(file, buf);
    }).then(function () { busy(false); cur.fileSaved = false; markDirty(); renderSetup(); }).catch(function (err) { busy(false); console.error(err); toast(t("loadFailed"), true); });
  });
  async function thumbOf(page, maxPx) {
    var vp1 = page.getViewport({ scale: 1 }), s = (maxPx || 240) / Math.max(vp1.width, vp1.height), vp = page.getViewport({ scale: s });
    var c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: vp }).promise;
    return c.toDataURL("image/jpeg", 0.7);
  }
  async function importPdfFile(file, buf) {
    var lib = await X.loadPdfjs();
    var doc = await lib.getDocument({ data: new Uint8Array(buf).slice(0), isEvalSupported: false }).promise;
    cur.src = { bytes: buf, type: "application/pdf", name: file.name };
    var n = doc.numPages;
    await choosePdfPage(doc, 1, file.name, n);
    var pick = $("page-pick"), box = $("page-thumbs");
    if (n > 1) {
      box.innerHTML = ""; pick.classList.remove("hidden");
      for (var i = 1; i <= Math.min(n, 24); i++) {
        var pg = await doc.getPage(i), url = await thumbOf(pg, 160);
        var b = document.createElement("button"); b.type = "button"; b.className = "page-thumb" + (i === 1 ? " on" : ""); b.dataset.page = i;
        b.innerHTML = '<img alt="" src="' + url + '"><span>' + escapeHtml(t("pageN", { n: i })) + "</span>";
        box.appendChild(b);
      }
      box.onclick = function (e) {
        var b2 = e.target.closest("[data-page]"); if (!b2) return;
        box.querySelectorAll(".page-thumb").forEach(function (x) { x.classList.toggle("on", x === b2); });
        busy(true); choosePdfPage(doc, parseInt(b2.dataset.page, 10), file.name, n).then(function () { busy(false); renderSetup(); }, function () { busy(false); });
      };
    } else pick.classList.add("hidden");
  }
  async function choosePdfPage(doc, num, name, count) {
    var page = await doc.getPage(num), vp = page.getViewport({ scale: 1 });
    var changedPage = cur.plan.source && (cur.plan.source.page !== num || cur.plan.source.name !== name);
    cur.plan.source = { kind: "pdf", name: name, page: num, pageCount: count, w: vp.width, h: vp.height, rotate: page.rotate || 0, mime: "application/pdf", thumb: await thumbOf(page, 240) };
    if (changedPage) cur.plan.scale = null;
  }
  async function importImageFile(file, buf) {
    var type = file.type || (/\.png$/i.test(file.name) ? "image/png" : "image/jpeg");
    if (!/png|jpe?g/i.test(type)) throw new Error("unsupported image");
    var bmp = await createImageBitmap(new Blob([buf], { type: type }));
    var longPx = Math.max(bmp.width, bmp.height), dpi = Math.max(96, longPx / 17);
    var c = document.createElement("canvas"), s = 240 / longPx; c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    cur.src = { bytes: buf, type: type, name: file.name };
    cur.plan.source = { kind: "image", name: file.name, page: 1, pageCount: 1, w: bmp.width * 72 / dpi, h: bmp.height * 72 / dpi, px: [bmp.width, bmp.height], dpi: dpi, mime: type, thumb: c.toDataURL("image/jpeg", 0.7) };
    cur.plan.scale = null;
    $("page-pick").classList.add("hidden");
  }

  /* ---------------- editor ---------------- */
  $("open-editor").addEventListener("click", function () {
    if (!cur.plan.source || !cur.src) { var w = $("setup-warn"); w.textContent = t("needSurvey"); w.classList.remove("hidden"); return; }
    openEditor(true);
  });
  function openEditor(push) {
    busy(true);
    document.body.classList.add("editor-open");
    ED.open(cur.plan, cur.src, {
      t: t, settings: function () { return settings; }, toast: toast, click: function () { playSound("click"); },
      onChange: function () { cur.dirty = true; },
      openCalibration: openCalModal, onTool: function () { setTimeout(updateCalPresetBtn, 0); }
    }).then(function () { busy(false); updateCalPresetBtn(); }, function (err) { busy(false); console.error(err); toast(t("loadFailed"), true); document.body.classList.remove("editor-open"); });
    if (push) { try { history.pushState({ view: "editor" }, ""); } catch (e) {} }
  }
  function closeEditor() { ED.close(); document.body.classList.remove("editor-open"); }
  $("ed-back").addEventListener("click", function () { closeEditor(); showView("setup"); });

  /* ---------------- calibration dialog ---------------- */
  var calMode = "two";
  function openCalModal(mode) {
    calMode = mode || "two";
    $("cal-two").classList.toggle("hidden", calMode !== "two");
    $("cal-preset").classList.toggle("hidden", calMode !== "preset");
    $("cal-parse").textContent = "";
    $("cal-modal").classList.remove("hidden");
    var el = calMode === "two" ? $("cal-dist") : $("cal-preset-ft");
    if (calMode === "two") el.value = "";
    setTimeout(function () { try { el.focus(); el.select(); } catch (e) {} }, 50);
  }
  function closeCalModal() { $("cal-modal").classList.add("hidden"); }
  $("cal-dist").addEventListener("input", function () { var f = G.parseFeet(this.value); $("cal-parse").textContent = isFinite(f) ? t("calParsed", { ft: (Math.round(f * 1000) / 1000) }) + "  (" + G.fmtFtIn(f) + ")" : (this.value ? t("calBad") : ""); });
  $("cal-preset-ft").addEventListener("input", function () { $("cal-preset-echo").textContent = this.value || "?"; });
  $("cal-cancel").addEventListener("click", function () { closeCalModal(); ED.cancelCalibration(); });
  $("cal-ok").addEventListener("click", calOk);
  $("cal-dist").addEventListener("keydown", function (e) { if (e.key === "Enter") calOk(); });
  $("cal-preset-ft").addEventListener("keydown", function (e) { if (e.key === "Enter") calOk(); });
  function calOk() {
    var ok;
    if (calMode === "two") { var f = G.parseFeet($("cal-dist").value); if (!(f > 0)) { $("cal-parse").textContent = t("calBad"); return; } ok = ED.applyTwoPoint(f); }
    else { var n = parseFloat(String($("cal-preset-ft").value).replace(",", ".")); if (!(n > 0)) return; ok = ED.applyPreset(n); }
    if (ok) { closeCalModal(); toast(t("calDone")); playSound("coin"); }
  }
  function updateCalPresetBtn() {
    var b = $("cal-preset-btn"); if (!b) return;
    var st = ED._state && ED._state();
    b.classList.toggle("hidden", !(st && st.tool === "calibrate" && cur.plan.source && cur.plan.source.kind === "pdf"));
  }
  $("cal-preset-btn").addEventListener("click", function () { openCalModal("preset"); });

  /* ---------------- save ---------------- */
  function folderName(id) { return t("f_" + id); }
  function defaultPlanName(p) {
    var job = p.setup.job === "other" ? (p.setup.jobOther || "Site Plan") : ({ driveway: "Driveway", patio: "Patio", "pool deck": "Pool Deck", walkway: "Walkway" }[p.setup.job] || "Site Plan");
    return [p.client.name, job].filter(Boolean).join(" - ") || job;
  }
  $("ed-save").addEventListener("click", function () {
    var p = cur.plan;
    $("save-name").value = p.name || defaultPlanName(p);
    var sel = $("save-to"); sel.innerHTML = FOLDERS.map(function (f) { return '<option value="' + f + '">' + escapeHtml(folderName(f)) + "</option>"; }).join("");
    sel.value = p.folder || JOB_FOLDER[p.setup.job] || "other";
    $("sheet-sync").textContent = "";
    $("save-modal").classList.remove("hidden");
  });
  $("save-cancel").addEventListener("click", function () { $("save-modal").classList.add("hidden"); });
  $("save-to").addEventListener("change", function () { cur.plan.folderManual = true; });
  $("save-go").addEventListener("click", function () {
    var p = cur.plan;
    p.name = $("save-name").value.trim() || defaultPlanName(p);
    p.folder = $("save-to").value;
    savePlan().then(function () {
      playSound("coin"); $("save-modal").classList.add("hidden"); toast(t("saved", { folder: folderName(p.folder) }));
      syncClientToSheet(p);
    }, function (err) { console.error(err); toast(t("saveFailed"), true); });
  });
  function savePlan() {
    var p = cur.plan;
    p.updated = new Date().toISOString();
    var thumb = ED.isOpen() ? ED.thumbnail(360) : null;
    if (thumb) p.thumb = thumb;
    var rec = JSON.parse(JSON.stringify(p));
    var writes = [DB.putPlan(rec)];
    if (!cur.fileSaved && cur.src) writes.push(DB.putFile(p.id, { bytes: cur.src.bytes, type: cur.src.type, name: cur.src.name }));
    return Promise.all(writes).then(function () { cur.fileSaved = true; cur.saved = true; cur.dirty = false; ED.markClean(); DB.persist(); });
  }
  function openSaved(id) {
    busy(true);
    Promise.all([DB.getPlan(id), DB.getFile(id)]).then(function (r) {
      var plan = r[0], file = r[1];
      if (!plan || !file) throw new Error("missing");
      cur = { plan: plan, src: { bytes: file.bytes, type: file.type, name: file.name }, dirty: false, saved: true, fileSaved: true };
      pickedClient = plan.clientId ? { id: plan.clientId, name: plan.client.name } : null; sheetBaseline = plan.sheetSnapshot || null;
      busy(false);
      for (var v in views) views[v].classList.toggle("hidden", v !== "setup");
      currentView = "setup"; renderSetup();
      openEditor(true);
    }).catch(function (e) { busy(false); console.error(e); toast(t("loadFailed"), true); });
  }

  /* ---------------- export ---------------- */
  var exportFormat = "pdf", lastFiles = null;
  function exportName() { return X.fileBase(cur.plan.client) + (exportFormat === "pdf" ? ".pdf" : ".jpg"); }
  function renderExport() {
    document.querySelectorAll("[data-export]").forEach(function (b) { var on = b.dataset.export === exportFormat; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    $("export-name").textContent = t("fileName", { name: exportName() });
  }
  $("ed-export").addEventListener("click", function () { $("export-result").classList.add("hidden"); renderExport(); $("exp-modal").classList.remove("hidden"); });
  $("exp-cancel").addEventListener("click", function () { $("exp-modal").classList.add("hidden"); });
  document.querySelectorAll("[data-export]").forEach(function (b) { b.addEventListener("click", function () { exportFormat = b.dataset.export; renderExport(); }); });
  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  }
  function toFiles(list) { try { return list.map(function (f) { return new File([f.blob], f.name, { type: f.blob.type }); }); } catch (e) { return null; } }
  function canShareFiles(files) { try { return !!(files && navigator.share && navigator.canShare && navigator.canShare({ files: files })); } catch (e) { return false; } }
  function deliver(list) {
    var files = toFiles(list);
    if (canShareFiles(files)) return navigator.share({ files: files, title: list[0].name }).catch(function (err) { if (!err || err.name !== "AbortError") downloadBlob(list[0].blob, list[0].name); });
    downloadBlob(list[0].blob, list[0].name); return Promise.resolve();
  }
  function buildExport() {
    var plan = ED.getPlan() || cur.plan;
    return X.buildPdf(plan, cur.src, { units: settings.units, labelSize: settings.labelSize }).then(function (r) {
      if (exportFormat === "pdf") return [{ name: r.name + ".pdf", blob: new Blob([r.bytes], { type: "application/pdf" }) }];
      return X.pdfToJpeg(r.bytes, 3600).then(function (b) { return [{ name: r.name + ".jpg", blob: b }]; });
    });
  }
  $("exp-go").addEventListener("click", function () {
    if (!cur.plan.scale) toast(t("noScaleExport"), true);
    busy(true, exportFormat === "pdf" ? t("buildingPdf") : t("buildingJpeg"));
    buildExport().then(function (files) {
      busy(false); lastFiles = files; window.__spLastExport = files;
      $("export-result-text").textContent = t("exported", { name: files[0].name });
      $("export-result").classList.remove("hidden");
      $("share-again").classList.toggle("hidden", !canShareFiles(toFiles(files)));
      return deliver(files);
    }).catch(function (err) { busy(false); console.error(err); toast(t("exportFailed"), true); });
  });
  $("share-again").addEventListener("click", function () { if (lastFiles) deliver(lastFiles); });
  $("download-again").addEventListener("click", function () { if (lastFiles) downloadBlob(lastFiles[0].blob, lastFiles[0].name); });

  /* ---------------- folders ---------------- */
  var openFolder = null;
  function countText(n) { return n === 0 ? t("count0") : n === 1 ? t("count1") : t("countN", { n: n }); }
  function whenShort(iso) { var d = new Date(iso); if (isNaN(d)) return ""; return d.toLocaleDateString(settings.lang === "es" ? "es-US" : "en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function renderFolders() {
    DB.listPlans().then(function (list) {
      list.sort(function (a, b) { return String(b.updated || "").localeCompare(String(a.updated || "")); });
      if (!openFolder) {
        $("folders-home").classList.remove("hidden"); $("folder-open").classList.add("hidden");
        $("folder-grid").innerHTML = FOLDERS.map(function (f) {
          var n = list.filter(function (p) { return (p.folder || "other") === f; }).length;
          return '<button type="button" class="folder" data-folder="' + f + '">' + FOLDER_ICON + "<span>" + escapeHtml(folderName(f)) + '</span><span class="count">' + escapeHtml(countText(n)) + "</span></button>";
        }).join("");
      } else {
        $("folders-home").classList.add("hidden"); $("folder-open").classList.remove("hidden");
        $("folder-title").textContent = folderName(openFolder);
        var items = list.filter(function (p) { return (p.folder || "other") === openFolder; });
        $("folder-list").innerHTML = items.length ? items.map(function (p) {
          var addr = [p.client && p.client.street, p.client && p.client.city].filter(Boolean).join(", ");
          return '<div class="proj plan-item"><button type="button" class="open" data-open="' + p.id + '">' +
            (p.thumb ? '<img class="pthumb" alt="" src="' + p.thumb + '">' : '<span class="pthumb"></span>') +
            '<span class="ptxt"><span class="name">' + escapeHtml(p.name || (p.client && p.client.name) || "—") + '</span><span class="desc">' + escapeHtml(addr) + '</span><span class="meta">' + escapeHtml(whenShort(p.updated)) + "</span></span></button>" +
            '<button type="button" class="ren" data-rename="' + p.id + '" aria-label="' + escapeHtml(t("rename")) + '">' + PENCIL + "</button>" +
            '<button type="button" class="del" data-del="' + p.id + '" aria-label="' + escapeHtml(t("delete")) + '">' + TRASH + "</button></div>";
        }).join("") : '<p class="empty">' + escapeHtml(t("emptyFolder")) + "</p>";
      }
    });
  }
  $("view-folders").addEventListener("click", function (e) {
    var f = e.target.closest("[data-folder]"); if (f) { openFolder = f.dataset.folder; renderFolders(); return; }
    var o = e.target.closest("[data-open]"); if (o) { if (!unsavedOk()) return; openSaved(o.dataset.open); return; }
    var r = e.target.closest("[data-rename]");
    if (r) {
      DB.getPlan(r.dataset.rename).then(function (p) {
        if (!p) return; var nn = prompt(t("renamePrompt"), p.name || ""); if (nn == null || !nn.trim()) return;
        p.name = nn.trim(); return DB.putPlan(p).then(function () { if (cur && cur.plan.id === p.id) cur.plan.name = p.name; renderFolders(); });
      });
      return;
    }
    var d = e.target.closest("[data-del]");
    if (d) {
      DB.getPlan(d.dataset.del).then(function (p) {
        if (!p || !confirm(t("confirmDelete", { name: p.name || "" }))) return;
        return DB.deletePlan(p.id).then(function () { toast(t("deleted")); if (cur && cur.plan.id === p.id) { cur.saved = false; cur.fileSaved = false; } renderFolders(); });
      });
    }
  });
  $("folder-back").addEventListener("click", function () { openFolder = null; renderFolders(); });

  /* ---------------- client list (Artistry Suite Data) ---------------- */
  var pickedClient = null, sheetBaseline = null, pickList = [];
  function sheetConfigured() { readSharedConnection(); return !!(settings.sheetUrl && settings.sheetKey); }
  function loadCache() { try { var c = JSON.parse(localStorage.getItem(CLIENTS_KEY) || "null"); return c && Array.isArray(c.clients) ? c : null; } catch (e) { return null; } }
  function saveCache(clients) { try { localStorage.setItem(CLIENTS_KEY, JSON.stringify({ saved: new Date().toISOString(), clients: clients })); } catch (e) {} }
  function sheetGet(params) {
    var u; try { u = new URL(settings.sheetUrl.trim()); } catch (e) { return Promise.reject(new Error("bad-url")); }
    Object.keys(params).forEach(function (k) { u.searchParams.set(k, params[k]); });
    u.searchParams.set("key", settings.sheetKey.trim());
    return fetch(u.toString(), { method: "GET", redirect: "follow", cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("http-" + r.status); return r.json(); })
      .then(function (j) { if (!j || j.ok !== true) throw new Error(j && j.error === "unauthorized" ? "unauthorized" : (j && j.error) || "bad-response"); return j; });
  }
  function fetchClients() { return sheetGet({ action: "list" }).then(function (j) { var l = Array.isArray(j.clients) ? j.clients : []; saveCache(l); return l; }); }
  function whenText(iso) { var d = new Date(iso); if (isNaN(d)) return ""; return d.toLocaleString(settings.lang === "es" ? "es-US" : "en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function norm(s) { return String(s || "").toLowerCase(); }
  function renderPickList() {
    var q = norm($("pick-search").value).trim();
    var items = pickList.slice().reverse().filter(function (c) { return !q || norm(c.name).indexOf(q) >= 0 || norm(c.street).indexOf(q) >= 0 || norm(c.city).indexOf(q) >= 0; });
    var box = $("pick-list");
    if (!items.length) { box.innerHTML = '<p class="empty">' + escapeHtml(pickList.length ? t("pickNone") : t("pickEmpty")) + "</p>"; return; }
    box.innerHTML = items.map(function (c) {
      var line2 = [c.street, [c.city, c.state, c.zip].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
      return '<button type="button" class="pick-item" data-pick="' + escapeHtml(c.id) + '"><span class="pn">' + escapeHtml(c.name) + '</span><span class="pa">' + escapeHtml(line2) + "</span></button>";
    }).join("");
  }
  function openPicker() {
    var panel = $("pick-panel"), status = $("pick-status");
    panel.classList.remove("hidden"); $("pick-search").value = "";
    if (!sheetConfigured()) {
      $("pick-search").classList.add("hidden"); status.className = "hint warn"; status.textContent = t("pickNeedSetup");
      $("pick-list").innerHTML = '<button type="button" class="ghost small" id="pick-settings">' + escapeHtml(t("goSettings")) + "</button>"; return;
    }
    $("pick-search").classList.remove("hidden");
    var cache = loadCache(); pickList = cache ? cache.clients : []; renderPickList();
    status.className = "hint"; status.textContent = t("pickLoading");
    fetchClients().then(function (list) { pickList = list; status.className = "hint"; status.textContent = t("pickFresh", { n: list.length }); renderPickList(); }, function () {
      var c = loadCache();
      if (c) { status.className = "hint warn"; status.textContent = t("pickCached", { n: c.clients.length, when: whenText(c.saved) }); }
      else { status.className = "hint bad"; status.textContent = t("pickFailNoCache"); }
    });
  }
  function contactSnapshot(src) {
    src = src || {};
    return { name: String(src.name || "").trim(), street: String(src.street || "").trim(), city: String(src.city || "").trim(), state: String(src.state || "").trim().toUpperCase(),
      zip: String(src.zip || "").trim(), phone: String(src.phone || "").trim(), email: String(src.email || "").trim() };
  }
  $("pick-btn").addEventListener("click", function () { if ($("pick-panel").classList.contains("hidden")) openPicker(); else $("pick-panel").classList.add("hidden"); });
  $("pick-close").addEventListener("click", function () { $("pick-panel").classList.add("hidden"); });
  $("pick-search").addEventListener("input", renderPickList);
  $("pick-panel").addEventListener("click", function (e) {
    if (e.target.closest("#pick-settings")) { $("pick-panel").classList.add("hidden"); showView("settings"); return; }
    var b = e.target.closest("[data-pick]"); if (!b) return;
    var c = pickList.filter(function (x) { return x.id === b.dataset.pick; })[0]; if (!c) return;
    pickedClient = { id: c.id, name: c.name }; sheetBaseline = contactSnapshot(c);
    cur.plan.clientId = c.id; cur.plan.sheetSnapshot = sheetBaseline;
    cur.plan.client = contactSnapshot(c); markDirty();
    $("pick-panel").classList.add("hidden"); renderSetup(); toast(t("picked", { name: c.name }));
  });
  function loadQueue() { try { var q = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); return Array.isArray(q) ? q : []; } catch (e) { return []; } }
  function storeQueue(q) { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch (e) {} }
  function setSync(msg, kind) { var el = $("sheet-sync"); if (el) { el.textContent = msg || ""; el.className = "hint" + (kind ? " " + kind : ""); } }
  // Fill-in writes only: never erase a value, only send fields that changed and are not empty. Sends updatedBy "Site Plan".
  function buildPayload(plan, id, baseline) {
    var curC = contactSnapshot(plan.client), base = contactSnapshot(baseline || {}), payload = { updatedBy: APP_NAME_FOR_SHEET }, any = false;
    ["name", "street", "city", "state", "zip", "phone", "email"].forEach(function (k) { if (curC[k] && curC[k] !== base[k]) { payload[k] = curC[k]; any = true; } });
    if (id) payload.id = id; else payload.addedBy = APP_NAME_FOR_SHEET;
    return any ? payload : null;
  }
  function syncClientToSheet(plan) {
    if (!sheetConfigured() || !plan.client.name) return;
    setSync(t("syncPending"));
    var resolve = plan.clientId ? Promise.resolve({ id: plan.clientId, row: null }) : fetchClients().then(function (list) {
      var key = norm(plan.client.name).trim() + "|" + norm(plan.client.street).trim();
      var m = list.filter(function (c) { return norm(c.name).trim() + "|" + norm(c.street).trim() === key; })[0];
      return { id: m ? m.id : "", row: m || null };
    });
    resolve.then(function (r) {
      var baseline = r.row ? contactSnapshot(r.row) : (plan.sheetSnapshot || null);
      var payload = buildPayload(plan, r.id, baseline);
      if (!payload) { setSync(""); return; }
      return sheetGet({ action: "upsert", client: JSON.stringify(payload) }).then(function (res) {
        plan.clientId = (res && res.id) || r.id || plan.clientId; plan.sheetSnapshot = contactSnapshot(plan.client);
        DB.getPlan(plan.id).then(function (p) { if (p) { p.clientId = plan.clientId; p.sheetSnapshot = plan.sheetSnapshot; DB.putPlan(p); } });
        setSync(t("savedSheet"));
      }, function () { var q = loadQueue().filter(function (x) { return x.planId !== plan.id; }); q.push({ planId: plan.id, client: payload }); storeQueue(q); setSync(t("willSync"), "warn"); });
    }).catch(function () { setSync(t("willSync"), "warn"); });
  }
  function flushQueue() {
    if (!sheetConfigured()) return; var q = loadQueue(); if (!q.length) return;
    var item = q[0];
    sheetGet({ action: "upsert", client: JSON.stringify(item.client) }).then(function () { storeQueue(loadQueue().slice(1)); flushQueue(); }, function () {});
  }
  window.addEventListener("online", flushQueue); setTimeout(flushQueue, 2000);

  /* ---------------- settings ---------------- */
  function renderSettings() {
    document.querySelectorAll("[data-setting]").forEach(function (b) { var on = settings[b.dataset.setting] === b.dataset.value; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    readSharedConnection();
    if (document.activeElement !== $("sheet-url")) $("sheet-url").value = settings.sheetUrl || "";
    if (document.activeElement !== $("sheet-key")) $("sheet-key").value = settings.sheetKey || "";
    $("version-label").textContent = "Artistry Site Plan · " + APP_VERSION;
    Promise.all([DB.listPlans(), DB.estimate()]).then(function (r) {
      var mb = r[1] && r[1].usage ? (r[1].usage / 1048576).toFixed(1) : "?";
      $("storage-info").textContent = t("storageInfo", { n: countText(r[0].length), mb: mb });
    }).catch(function () {});
  }
  $("view-settings").addEventListener("click", function (e) {
    var b = e.target.closest("[data-setting]"); if (!b) return;
    settings[b.dataset.setting] = b.dataset.value; saveSettings();
    if (b.dataset.setting === "theme") applyTheme();
    if (b.dataset.setting === "lang") applyLanguage();
    if (b.dataset.setting === "sound") updateMuteUi();
    renderSettings();
  });
  $("sheet-url").addEventListener("input", function () { settings.sheetUrl = this.value.trim(); writeSharedConnection(); });
  $("sheet-key").addEventListener("input", function () { settings.sheetKey = this.value.trim(); writeSharedConnection(); });
  $("sheet-test").addEventListener("click", function () {
    var st = $("sheet-status");
    settings.sheetUrl = $("sheet-url").value.trim(); settings.sheetKey = $("sheet-key").value.trim(); writeSharedConnection();
    if (!settings.sheetUrl || !settings.sheetKey) { st.className = "hint warn"; st.textContent = t("testNeed"); return; }
    st.className = "hint"; st.textContent = t("testing");
    fetchClients().then(function (list) { st.className = "hint"; st.textContent = t("testOk", { n: list.length }); flushQueue(); },
      function (err) { st.className = "hint bad"; st.textContent = err && err.message === "unauthorized" ? t("testBadKey") : t("testFail"); });
  });
  function applyTheme() {
    var light = settings.theme === "light"; document.body.classList.toggle("light", light);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", light ? "#355e3b" : "#000000");
    if (ED.isOpen()) ED.refresh();
  }
  function applyLanguage() {
    document.documentElement.lang = settings.lang;
    document.querySelectorAll("[data-i18n]").forEach(function (el) { var v = lookupText(el.getAttribute("data-i18n")); if (v == null) v = el.getAttribute("data-i18n-fb"); if (v != null) el.textContent = v; });
    document.querySelectorAll("[data-i18n-ph]").forEach(function (el) { var v = lookupText(el.getAttribute("data-i18n-ph")); if (v == null) v = el.getAttribute("data-i18n-ph-fb"); if (v != null) el.setAttribute("placeholder", v); });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (el) { var v = lookupText(el.getAttribute("data-i18n-aria")); if (v == null) v = el.getAttribute("data-i18n-aria-fb"); if (v != null) el.setAttribute("aria-label", v); });
    updateMuteUi();
    if (currentView === "setup") renderSetup();
    if (currentView === "folders") renderFolders();
    if (ED.isOpen()) ED.refresh();
    var bar = document.getElementById("as-update-bar"); if (bar) { bar.textContent = t("updateReady"); bar.setAttribute("aria-label", t("updateReady")); }
  }
  $("start-version").textContent = APP_VERSION;
  applyTheme(); applyLanguage(); updateMuteUi();
  // Warm up the PDF engine in the background so opening a survey is quick.
  setTimeout(function () { X.loadPdfjs().catch(function () {}); }, 1500);

  /* ---------------- updates (same pattern as the other Artistry apps) ---------------- */
  function hasUnsavedWork() { return !$("busy").classList.contains("hidden") || !!(cur && cur.dirty); }
  function showUpdateBar() {
    if (document.getElementById("as-update-bar")) return;
    var bar = document.createElement("button"); bar.id = "as-update-bar"; bar.type = "button";
    bar.textContent = t("updateReady"); bar.setAttribute("aria-label", t("updateReady"));
    bar.addEventListener("click", function () { window.location.reload(); });
    document.body.classList.add("has-update-bar"); document.body.appendChild(bar);
  }
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    var hadController = !!navigator.serviceWorker.controller, reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (reloading) return;
      if (!hadController) { hadController = true; return; }
      if (hasUnsavedWork()) { showUpdateBar(); return; }
      reloading = true; window.location.reload();
    });
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(function (reg) {
        function check() { try { reg.update(); } catch (e) {} }
        check(); document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") check(); });
      }).catch(function () {});
    });
  }
  window.addEventListener("beforeunload", function (e) { if (cur && cur.dirty && (cur.plan.shapes.length || cur.plan.scale)) { e.preventDefault(); e.returnValue = ""; } });
  window.__sp = { t: t, settings: settings, cur: function () { return cur; }, newPlan: newPlan, renderSetup: renderSetup, buildExport: buildExport, savePlan: savePlan, openSaved: openSaved, syncClientToSheet: syncClientToSheet, buildPayload: buildPayload, version: APP_VERSION };
})();
