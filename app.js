(function () {
  const WS_URL = "ws://localhost:9090";
  const CMD_TOPIC = "/cmd_vel";
  const PUBLISH_HZ = 10;
  const INTERVAL_MS = Math.floor(1000 / PUBLISH_HZ);

  const SPEEDS = {
    forward: { linear: 0.6, angular: 0.0, label: "FORWARD" },
    backward: { linear: -0.6, angular: 0.0, label: "BACKWARD" },
    left: { linear: 0.0, angular: 0.9, label: "LEFT" },
    right: { linear: 0.0, angular: -0.9, label: "RIGHT" },
    stop: { linear: 0.0, angular: 0.0, label: "STOP" }
  };

  const keyToCommand = {
    w: "forward",
    ArrowUp: "forward",
    s: "backward",
    ArrowDown: "backward",
    a: "left",
    ArrowLeft: "left",
    d: "right",
    ArrowRight: "right"
  };

  const connectionStatusEl = document.getElementById("connectionStatus");
  const currentCommandEl = document.getElementById("currentCommand");
  const buttons = Array.from(document.querySelectorAll(".control-btn"));

  let ros = null;
  let cmdVelTopic = null;
  let publishTimer = null;
  let activeCommand = "stop";
  let activeSource = null;
  let pressedKeys = new Set();

  function setConnectionStatus(connected) {
    connectionStatusEl.textContent = connected ? "Connected" : "Disconnected";
    connectionStatusEl.classList.toggle("connected", connected);
    connectionStatusEl.classList.toggle("disconnected", !connected);
  }

  function updateCurrentCommandLabel(command) {
    currentCommandEl.textContent = SPEEDS[command].label;
  }

  function publishCommand(command) {
    if (!cmdVelTopic) return;
    const speed = SPEEDS[command] || SPEEDS.stop;
    const msg = new ROSLIB.Message({
      linear: { x: speed.linear, y: 0.0, z: 0.0 },
      angular: { x: 0.0, y: 0.0, z: speed.angular }
    });
    cmdVelTopic.publish(msg);
  }

  function clearPublishLoop() {
    if (publishTimer !== null) {
      clearInterval(publishTimer);
      publishTimer = null;
    }
  }

  function highlightActiveButton(command) {
    buttons.forEach((btn) => {
      const isActive = btn.dataset.command === command && command !== "stop";
      btn.classList.toggle("active", isActive);
    });
    if (command === "stop") {
      const stopButton = document.getElementById("btnStop");
      stopButton.classList.add("active");
      window.setTimeout(() => stopButton.classList.remove("active"), 120);
    }
  }

  function startCommand(command, source) {
    if (!SPEEDS[command]) return;
    if (activeCommand === command && publishTimer !== null) return;

    activeCommand = command;
    activeSource = source;
    updateCurrentCommandLabel(command);
    highlightActiveButton(command);

    clearPublishLoop();
    publishCommand(command);
    publishTimer = window.setInterval(() => publishCommand(command), INTERVAL_MS);
  }

  function stopRobot() {
    activeCommand = "stop";
    activeSource = null;
    updateCurrentCommandLabel("stop");
    highlightActiveButton("stop");
    clearPublishLoop();
    publishCommand("stop");
  }

  function resolveKeyboardCommand() {
    const priority = ["w", "ArrowUp", "s", "ArrowDown", "a", "ArrowLeft", "d", "ArrowRight"];
    for (const key of priority) {
      if (pressedKeys.has(key)) return keyToCommand[key];
    }
    return null;
  }

  function handleKeyDown(event) {
    const command = keyToCommand[event.key];
    if (!command) return;
    event.preventDefault();
    pressedKeys.add(event.key);
    const resolved = resolveKeyboardCommand();
    if (resolved) startCommand(resolved, "keyboard");
  }

  function handleKeyUp(event) {
    const command = keyToCommand[event.key];
    if (!command) return;
    event.preventDefault();
    pressedKeys.delete(event.key);

    const nextCommand = resolveKeyboardCommand();
    if (nextCommand) {
      startCommand(nextCommand, "keyboard");
    } else if (activeSource === "keyboard") {
      stopRobot();
    }
  }

  function bindButtonEvents(button, command) {
    const begin = (event) => {
      event.preventDefault();
      startCommand(command, "button");
    };
    const end = (event) => {
      event.preventDefault();
      if (activeSource === "button") {
        stopRobot();
      }
    };

    if (command === "stop") {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        stopRobot();
      });
      return;
    }

    button.addEventListener("mousedown", begin);
    button.addEventListener("mouseup", end);
    button.addEventListener("mouseleave", end);
    button.addEventListener("touchstart", begin, { passive: false });
    button.addEventListener("touchend", end, { passive: false });
    button.addEventListener("touchcancel", end, { passive: false });
  }

  function connectRos() {
    ros = new ROSLIB.Ros({ url: WS_URL });

    cmdVelTopic = new ROSLIB.Topic({
      ros,
      name: CMD_TOPIC,
      messageType: "geometry_msgs/Twist"
    });

    ros.on("connection", function () {
      setConnectionStatus(true);
    });

    ros.on("close", function () {
      setConnectionStatus(false);
      stopRobot();
    });

    ros.on("error", function () {
      setConnectionStatus(false);
      stopRobot();
    });
  }

  function setupUi() {
    buttons.forEach((button) => {
      bindButtonEvents(button, button.dataset.command);
    });

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", () => {
      pressedKeys.clear();
      stopRobot();
    });
  }

  function init() {
    setConnectionStatus(false);
    updateCurrentCommandLabel("stop");
    setupUi();
    connectRos();
  }

  init();
})();
