//
// f_dot_go.js
// f_dot go websockets.
//
// adapted from golang gorilla websockets
//
// created by i2097i
//

import * as FDotCanvas from "./canvas.js"

const fDotLinks = [
  "f_dot",
  "projector_link",
  "editor_link",
  "history_link",
]

var fDotLinkClickListener;

var ws;
var connectDelay = 4444;
var autoReconnect = true;
var connectTimer = null;
var lastMessageWasTimeout = false;
var singleInputMode = false;
var linkBaton = "f_dot";
var submitProjectionMovementTimeout;
var submitCanvasUpdateTimeout;
var projectionMovement = {
  x: 0,
  y: 0,
  z: 0
};

function escapeHtml(unsafe) {
  return String(unsafe ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function scrollDisplayIntoView() {
  setTimeout(function() {
    document.getElementById('display').scrollIntoView({
      block: "end"
    });
  }, 111);
}

function sendControl(event) {
  if (singleInputMode) {
    submitSingleInput(event);
  } else {
    ws.send(JSON.stringify({"uuid": event.target.getAttribute("id")})+"\n");
  }
}

function submitSingleInput(event) {
  ws.send(JSON.stringify({"uuid": event.target.getAttribute("id"), "new_value": event.target.value})+"\n");
}

function submitProjectionMovement() {
  if (!isProjecting()) {
    console.error("cannot submit projection movement from here!");
    return;
  }

  if (submitProjectionMovementTimeout) {
    clearTimeout(submitProjectionMovementTimeout);
  }
  submitProjectionMovementTimeout = setTimeout(function() {
    console.info("submitProjectionMovement:", projectionMovement);
    ws.send(JSON.stringify({
      "uuid": FDotCanvas.projectedFrom()["uuid"],
      "position": projectionMovement
    })+"\n");
  }, 44);
}

function submitCanvasUpdate(position, rotation) {
  if (!isProjecting()) {
    console.error("cannot submit projection movement from here!");
    return;
  }

  const validPosition = FDotCanvas.getValidCoordinate(position);
  const validRotation = FDotCanvas.getValidCoordinate(rotation);
  let isValid = true;
  if (validPosition === false) {
    console.error("invalid position!", position);
    isValid = false;
  }

  if (validRotation === false) {
    console.error("invalid rotation!", rotation);
    isValid = false;
  }

  if (!isValid) {
    console.info("update open_system admin with invalid data!");
    return;
  }

  if (submitCanvasUpdateTimeout) {
    clearTimeout(submitCanvasUpdateTimeout);
  }
  submitCanvasUpdateTimeout = setTimeout(function() {
    console.info("submitCanvasUpdate:");
    console.log([validPosition, validRotation]);
    ws.send(JSON.stringify({
      "uuid": FDotCanvas.projectedFrom()["uuid"],
      "position": validPosition,
      "rotation": validRotation
    })+"\n");
  }, 44);
}

function isProjecting() {
  return document.getElementById('projector_link').className.includes("baton");
}

function onclose(event) {
  console.log('onclose', event);
  console.log('code:', event.code);
  console.log('reason:', event.reason);
  console.log('clean:', event.wasClean);

  clearTimeout(connectTimer);

  // check if server closed connection due to timeout
  // note: some browsers may not properly receive the close reason
  var isTimeoutClose = false;

  // check multiple conditions for timeout detection
  if (event.reason && event.reason.includes('Connection timeout')) {
    isTimeoutClose = true;
  } else if (event.code === 1000 && event.wasClean && lastMessageWasTimeout) {
    // fallback: if we received a timeout message just before close
    isTimeoutClose = true;
  }

  if (isTimeoutClose || lastMessageWasTimeout) {
    // server explicitly closed due to timeout - don't reconnect

    if (!lastMessageWasTimeout) {
      // only log if we didn't already log in onmessage
      var timeoutReason = event.reason || 'connection closed by server due to timeout';
      console.log('SERVER TIMEOUT: ' + timeoutReason, 'error');
      console.log('connection terminated by server - no auto-reconnect', 'error');
    }

    // reset the flag for next connection
    lastMessageWasTimeout = false;
  } else if (autoReconnect) {
    console.info('disconnected, reconnecting in ' + (connectDelay / 1000) + ' seconds');
    connectTimer = setTimeout(connectWebsockets, connectDelay);
  } else {
    console.info('disconnected');
  }
}

function onopen(event) {
  console.info('onopen', event);

  // reset timeout flag on new connection
  lastMessageWasTimeout = false;

  ws.onclose = onclose;
}

function onmessage(event) {
  console.info('onmessage', event);

  // Check if this is a timeout message
  if (event.data && event.data.includes && event.data.includes('Connection timeout')) {
    lastMessageWasTimeout = true;
    autoReconnect = false; // Disable auto-reconnect immediately

    // Log the timeout message prominently
    console.log('SERVER TIMEOUT: ' + event.data, 'error');
    console.log('connection will close - no auto-reconnect', 'error');
    return; // Don't log as regular message
  }

  if (typeof event.data !== "string" || event.data.length == 0) {
    return;
  }
  // rely on json parser exception
  try {
    // if pars-able, it is implicitly controls or canvas
    var parsed = JSON.parse(event.data);
    if (Array.isArray(parsed)) {
      // if array, controls
      document.getElementById('controls').innerHTML = generateControls(parsed);
    } else {
      // if object, canvas
      document.getElementById('projector_link').click();
      FDotCanvas.load(parsed, submitCanvasUpdate);
      projectionMovement = FDotCanvas.projectedFrom()["position"]
      clearControlsBaton();
    }

    var buttons = document.getElementById("controls").children; // HTMLCollection
    for (var i = 0; i < buttons.length; i++) {
      var htmlEl = buttons.item(i)
      switch(htmlEl.tagName) {
        case "BUTTON":
          htmlEl.addEventListener("click", sendControl);
          break;
        case "INPUT":
          htmlEl.addEventListener("keydown", onSingleInputKeydown);
          htmlEl.focus();
          break;
        default:
          break;
      }
    }
    if (isProjecting()) {
      clearControlsBaton();
    } else {
      moveBaton();
    }
  } catch (error) {
    console.info("onmessage json parser error:", error);
    if (!error.message.toLowerCase().includes("json.parse") &&
      !error.message.toLowerCase().includes("json parse error")
    ) {
      console.error("onmessage parse error!", error);
      console.error("onmessage data:", event.data);
    } else {
      // otherwise assume display
      var node = document.createElement("div");
      node.className = "display_text";
      node.innerHTML = escapeHtml(event.data);
      document.getElementById('display').appendChild(node);
      scrollDisplayIntoView();
    }
  }
}

function onerror(event) {
  console.error('onerror', event);
  clearTimeout(connectTimer);

  if (autoReconnect) {
    console.log('unable to connect, retrying in ' + (connectDelay / 1000) + ' seconds', 'error');
    connectTimer = setTimeout(connectWebsockets, connectDelay);
  } else {
    console.info('disconnected');
  }
}

export function connectWebsockets() {
  console.info('attempting to connect')

  // reset timeout flag for new connection
  lastMessageWasTimeout = false;

  ws = new WebSocket(
    location.protocol === 'https:'
      ? 'wss://' + window.location.host + "/render"
      : 'ws://' + window.location.host + "/render"
  );
  ws.onopen = onopen;
  ws.onmessage = onmessage;
  ws.onerror = onerror;
}

function generateControls(controls) {
  if (!Array.isArray(controls)) {
    console.error("invalid controls!", controls);
    return;
  }
  var controlsHtml = "";
  singleInputMode = false;
  for(var i = 0; i < controls.length; i++) {
    if (typeof controls[i].type !== "undefined") {
      singleInputMode = true;
      // value input
      switch(controls[i].type) {
        case "text":
          controlsHtml = controlsHtml + `<input id="${controls[i].uuid}" type="${controls[i].type}" placeholder="${escapeHtml(controls[i].name)}"></input>`
          break;
        default:
          break;
      }

    } else {
      // default menu options
      controlsHtml = controlsHtml + `<button id="${controls[i].uuid}"><pre>${escapeHtml(controls[i].name)}</pre></button>`;
    }
  }

  return controlsHtml;
}

function moveBaton(reverse) {
  if (isProjecting()) {
    return;
  }

  var currentHolder = null;
  var nextHolder = null;

  const buttons = document.getElementById("controls").children; // HTMLCollection
  for (var i = 0; i < buttons.length; i++) {
    const button = buttons.item(i);
    if (button.className == "baton") {
      currentHolder = button;
      if (reverse === true) {
        nextHolder = (i == 0) ? buttons.item(buttons.length - 1) : buttons.item(i - 1);
      } else {
        nextHolder = (i == (buttons.length - 1)) ? buttons.item(0) : buttons.item(i + 1);
      }
    }
  }
  if (currentHolder === null) {
    nextHolder = buttons.item(0);
  } else {
    currentHolder.className = "";
  }

  nextHolder.className = "baton";
  nextHolder.scrollIntoView({
    block: "end"
  });
}

function batonSelected() {
  const buttons = document.getElementById("controls").children; // HTMLCollection
  for (var i = 0; i < buttons.length; i++) {
    const button = buttons.item(i);
    if (button.className == "baton") {
      button.click();
    }
  }
}

function clearControlsBaton() {
  const buttons = document.getElementById("controls").children; // HTMLCollection
  for (var i = 0; i < buttons.length; i++) {
    buttons.item(i).className = "";
  }
}

function onSingleInputKeydown(event) {
  if (!singleInputMode) {
    console.error("invalid call to onSingleInputKeydown!");
    return
  }

  const key = event.key.toLowerCase();
  console.info(`onSingleInputKeydown: event.key = "${key}"`);
  switch(key) {
    case "enter":
      if (typeof event.target.value === 'string') {
        event.target.value = event.target.value.trim();
        sendControl(event);
      } else {
        console.error("invalid new_value!", event.target.value);
      }
      break;
    default:
      console.info(event.target.value);
      break;
  }
}

function onDocumentKeyPress(event) {
  if (singleInputMode) {
    return;
  }

  let projectorHandled = false;
  if (isProjecting()) {
    projectorHandled = FDotCanvas.handleKeyPress(event)
  }
  if (projectorHandled) {
    return;
  }

  const key = event.key.toLowerCase();
  console.info(`onDocumentKeyPress: event.key = "${key}"`);
  switch(key) {
    case "tab":
      console.info("tab key pressed!");
      event.preventDefault();
      moveBaton();
      break;
    case "enter":
      event.preventDefault();
      batonSelected();
      break;
    case "w":
    case "arrowup":
      if (isProjecting()) {
        // move projected glyph
        projectionMovement.x += FDotCanvas.MOVE_STEP;
        submitProjectionMovement();
      }
      event.preventDefault();
      break;
    case "a":
    case "arrowleft":
      event.preventDefault();
      if (isProjecting()) {
        // move projected glyph
        projectionMovement.y += FDotCanvas.MOVE_STEP;
        submitProjectionMovement();
      } else {
        moveBaton(true);
      }
      break;
    case "s":
    case "arrowdown":
      if (isProjecting()) {
        // move projected glyph
        projectionMovement.x -= FDotCanvas.MOVE_STEP;
        submitProjectionMovement();
      }
      event.preventDefault();
      break;
    case "d":
    case "arrowright":
      event.preventDefault();
      if (isProjecting()) {
        // move projected glyph
        projectionMovement.y -= FDotCanvas.MOVE_STEP;
        submitProjectionMovement();
      } else {
        moveBaton();
      }
      break;
    case "z":
      event.preventDefault();
      if (isProjecting()) {
        // move projected glyph
        projectionMovement.z -= FDotCanvas.MOVE_STEP;
        submitProjectionMovement();
      }
      break;
    case "x":
      event.preventDefault();
      if (isProjecting()) {
        // move projected glyph
        projectionMovement.z += FDotCanvas.MOVE_STEP;
        submitProjectionMovement();
      }
      break;
    default:
      break;
  }
}

function fDotMenuButtonClick(event) {
  console.info("fDotMenuButtonClick(event)", event);
  let fDotMenuContainer = document.getElementById("f_dot_menu_container");
  if (fDotMenuContainer.className.includes("hidden")) {
    fDotMenuContainer.style["z-index"] = 11;
    fDotMenuContainer.className = "";
  } else {
    fDotMenuContainer.className = "hidden";
    setTimeout(function() {
      fDotMenuContainer.style["z-index"] = -9;
    }, 555);
  }
}

function fDotLinkClick(event) {
  console.info("fDotLinkClick(event)", event);
  var newBaton = event.target.id.replace("_link", "");
  if (newBaton !== "f_dot") {
    document.getElementById("f_dot_link").style.display = "block";
    document.getElementById("controls").className = "hidden";
    fDotLinkClickListener = document.getElementById("f_dot_link").addEventListener('click', fDotLinkClick);
    document.getElementById("display").style.display = "none";
    document.getElementById("browser_container").style.display = "block";
    // load view
    switch(newBaton) {
      case "projector":
        canvas
        document.getElementById("browser_container").style.display = "none";
        document.getElementById("canvas").style.display = "block";
        if (!FDotCanvas.isLoaded()) {
          FDotCanvas.clear();
        }
        break;
      case "editor":
        // load editor
        document.getElementById("canvas").style.display = "none";
        document.getElementById("browser").src = "http://127.0.0.1:8443";
        break;
      case "history":
        // load history
        document.getElementById("canvas").style.display = "none";
        document.getElementById("browser").src = "http://127.0.0.1:2997";
        break;
      default:
        break;
    }
  } else {
    document.getElementById("display").style.display = "block";
    document.getElementById("f_dot_link").removeEventListener(fDotLinkClickListener, fDotLinkClick);
    document.getElementById("f_dot_link").style.display = "none";
    document.getElementById("browser_container").style.display = "none";
    document.getElementById("canvas").style.display = "none";
    document.getElementById("controls").className = "";
    scrollDisplayIntoView();
  }

  document.getElementById(`${linkBaton}_link`).className = "";
  linkBaton = newBaton;
  event.target.className = "baton";
  document.getElementById("f_dot_menu_container").className = "hidden";
}

export function configureDom() {
  // configure keyboard input processing
  document.addEventListener('keydown', onDocumentKeyPress);

  // configure menu button click
  const b = document.getElementById("f_dot_menu_button");
  b.addEventListener('click', fDotMenuButtonClick);

  fDotLinks.forEach((k) => {
    if (k !== "f_dot") {
      document.getElementById(k).addEventListener('click', fDotLinkClick);
    }
  });
}
