// ZymoNavigator Simulator Control Logic
document.addEventListener("DOMContentLoaded", () => {
    // --- State Variables ---
    let state = {
        medium: "sourdough",
        mode: "auto", // "auto" or "manual"
        battery: 94,
        running: true,
        ciliaFreq: 12.5, // Hz
        velocity: { x: 0, y: 0 },
        position: { x: 200, y: 150 },
        targetAngle: 0,
        currentAngle: 0,
        payloadNutrients: 100,
        payloadAlkali: 100,
        
        // Chemical parameters
        temperature: 26.5,
        pH: 5.80,
        ethanol: 0.0,
        co2: 0.10,
        depth: 4.2,
        
        // Fermentation timelines
        elapsedTime: 0, // simulated minutes
        totalFermentationTime: 480, // 8 hours in minutes
    };

    const mediumConfig = {
        sourdough: {
            viscosity: 0.96, // High friction
            startPH: 5.80,
            endPH: 3.80,
            maxEthanol: 2.10,
            maxCO2: 1.95,
            tempBase: 26.5,
            densityYeast: 35,
            densityBacteria: 60,
            actionLabels: ["STABILIZING", "MONITORING LOG PHASE", "PREPARE FOR SHAPING", "REDUCE TEMP / BAKE"],
        },
        kombucha: {
            viscosity: 0.30, // Low friction
            startPH: 4.50,
            endPH: 2.80,
            maxEthanol: 0.60,
            maxCO2: 0.85,
            tempBase: 23.0,
            densityYeast: 20,
            densityBacteria: 40,
            actionLabels: ["AERATING", "ACIDIFYING", "BOTTLE FOR SECONDARY", "REFRIGERATE"],
        },
        "yeast-beer": {
            viscosity: 0.20, // Very low friction
            startPH: 5.20,
            endPH: 4.10,
            maxEthanol: 6.20,
            maxCO2: 2.80,
            tempBase: 19.5,
            densityYeast: 80,
            densityBacteria: 5,
            actionLabels: ["LAG PHASE", "PRIMARY ATTENUATION", "CHECK GRAVITY / DIACETYL REST", "COLD CRASH NOW"],
        }
    };

    // --- DOM Elements ---
    const canvas = document.getElementById("simCanvas");
    const ctx = canvas.getContext("2d");
    const selectMedium = document.getElementById("select-medium");
    const btnAuto = document.getElementById("btn-mode-auto");
    const btnManual = document.getElementById("btn-mode-manual");
    const manualPad = document.getElementById("manual-controls");
    const btnDisperseNutrients = document.getElementById("btn-disperse-nutrients");
    const btnDisperseAlkali = document.getElementById("btn-disperse-alkali");
    
    // HUD Fields
    const hudTemp = document.getElementById("hud-temp");
    const hudPH = document.getElementById("hud-ph");
    const hudEthanol = document.getElementById("hud-ethanol");
    const hudCO2 = document.getElementById("hud-co2");
    const hudDepth = document.getElementById("hud-depth");
    const hudSpeed = document.getElementById("hud-speed");
    const hudCilia = document.getElementById("hud-cilia");
    const batteryLevel = document.querySelector(".battery-level");
    
    // Predictions
    const phaseLbl = document.getElementById("phase-lbl");
    const peakTimer = document.getElementById("peak-timer");
    const actionLbl = document.getElementById("action-lbl");
    
    // Logs
    const logList = document.getElementById("log-list");

    // Keyboard keys pressed
    const keys = { w: false, a: false, s: false, d: false, ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false };

    // Set canvas dimensions
    function resizeCanvas() {
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
    }
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    // --- Logs Function ---
    function addLog(text, type = "info") {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const item = document.createElement("div");
        item.className = `log-item ${type}`;
        item.innerHTML = `[${time}] ${text}`;
        logList.appendChild(item);
        logList.scrollTop = logList.scrollHeight;

        // Keep last 40 logs
        while (logList.childNodes.length > 40) {
            logList.removeChild(logList.firstChild);
        }
    }

    // --- Chart.js Configuration ---
    const chartCtx = document.getElementById("telemetryChart").getContext("2d");
    
    const chartData = {
        labels: [],
        datasets: [
            {
                label: "pH Level",
                borderColor: "#00f0ff",
                backgroundColor: "rgba(0, 240, 255, 0.1)",
                data: [],
                yAxisID: "y-ph",
                borderWidth: 2,
                tension: 0.3,
                fill: false
            },
            {
                label: "Ethanol (%)",
                borderColor: "#bf55ec",
                backgroundColor: "rgba(191, 85, 236, 0.1)",
                data: [],
                yAxisID: "y-ethanol",
                borderWidth: 2,
                tension: 0.3,
                fill: false
            },
            {
                label: "CO2 (atm)",
                borderColor: "#ff793f",
                backgroundColor: "rgba(255, 121, 63, 0.1)",
                data: [],
                yAxisID: "y-ethanol",
                borderWidth: 1.5,
                tension: 0.3,
                fill: false,
                borderDash: [5, 5]
            }
        ]
    };

    const telemetryChart = new Chart(chartCtx, {
        type: 'line',
        data: chartData,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    display: true,
                    labels: {
                        color: "#8e9bb3",
                        font: { size: 10, family: "Inter" }
                    }
                }
            },
            scales: {
                x: {
                    grid: { color: "rgba(255, 255, 255, 0.05)" },
                    ticks: { color: "#8e9bb3", font: { size: 9 } }
                },
                "y-ph": {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    min: 2.5,
                    max: 6.5,
                    grid: { color: "rgba(255, 255, 255, 0.05)" },
                    ticks: { color: "#00f0ff", font: { size: 9 } },
                    title: { display: true, text: "pH", color: "#00f0ff", font: { size: 10 } }
                },
                "y-ethanol": {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    min: 0,
                    max: 7,
                    grid: { drawOnChartArea: false },
                    ticks: { color: "#bf55ec", font: { size: 9 } },
                    title: { display: true, text: "Ethanol / CO2", color: "#bf55ec", font: { size: 10 } }
                }
            }
        }
    });

    // Reset chart data based on selected medium
    function resetTelemetryChart() {
        const config = mediumConfig[state.medium];
        telemetryChart.options.scales["y-ph"].max = Math.ceil(config.startPH + 0.5);
        telemetryChart.options.scales["y-ph"].min = Math.floor(config.endPH - 0.5);
        telemetryChart.options.scales["y-ethanol"].max = Math.ceil(Math.max(config.maxEthanol, config.maxCO2) + 1);
        
        chartData.labels = [];
        chartData.datasets[0].data = [];
        chartData.datasets[1].data = [];
        chartData.datasets[2].data = [];
        telemetryChart.update();
    }

    // Add telemetry point
    function addTelemetryDataPoint() {
        state.elapsedTime += 5; // increment simulated time
        const label = `${state.elapsedTime}m`;
        
        chartData.labels.push(label);
        chartData.datasets[0].data.push(state.pH.toFixed(2));
        chartData.datasets[1].data.push(state.ethanol.toFixed(2));
        chartData.datasets[2].data.push(state.co2.toFixed(2));
        
        if (chartData.labels.length > 25) {
            chartData.labels.shift();
            chartData.datasets[0].data.shift();
            chartData.datasets[1].data.shift();
            chartData.datasets[2].data.shift();
        }
        telemetryChart.update();
    }

    // --- Simulation Physics Particles ---
    let particles = [];
    let bubbles = [];
    let dispenserParticles = [];

    function initBioParticles() {
        particles = [];
        bubbles = [];
        dispenserParticles = [];
        const config = mediumConfig[state.medium];

        // Create Yeast Cells (large beige circles)
        for (let i = 0; i < config.densityYeast; i++) {
            particles.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                radius: Math.random() * 6 + 6,
                type: "yeast",
                color: "rgba(230, 204, 160, 0.45)",
                vx: (Math.random() - 0.5) * 0.2,
                vy: (Math.random() - 0.5) * 0.2,
                health: Math.random() * 0.5 + 0.5
            });
        }

        // Create Bacteria (small green/cyan capsules)
        for (let i = 0; i < config.densityBacteria; i++) {
            particles.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                radius: Math.random() * 2 + 1.5,
                type: "bacteria",
                color: "rgba(0, 255, 136, 0.35)",
                vx: (Math.random() - 0.5) * 0.4,
                vy: (Math.random() - 0.5) * 0.4,
                length: Math.random() * 4 + 4,
                angle: Math.random() * Math.PI * 2
            });
        }

        // Create Nutrients (tiny gold dots)
        for (let i = 0; i < 40; i++) {
            particles.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                radius: Math.random() * 1.5 + 0.5,
                type: "nutrient",
                color: "rgba(241, 196, 15, 0.7)",
                vx: 0,
                vy: 0
            });
        }
    }

    // --- Setup / Reset medium ---
    function setMedium(mediumKey) {
        state.medium = mediumKey;
        const config = mediumConfig[mediumKey];
        
        state.pH = config.startPH;
        state.ethanol = 0.0;
        state.co2 = 0.05;
        state.temperature = config.tempBase + (Math.random() - 0.5) * 0.5;
        state.elapsedTime = 0;
        state.battery = 94;
        state.position = { x: canvas.width / 2, y: canvas.height / 2 };
        state.velocity = { x: 0, y: 0 };
        
        initBioParticles();
        resetTelemetryChart();
        addTelemetryDataPoint();

        addLog(`Fermentation medium changed to: ${selectMedium.options[selectMedium.selectedIndex].text}`, "warning");
        addLog(`Auto-calibration: Starting pH is ${state.pH.toFixed(2)}, temperature calibrated.`, "info");
    }

    // --- Interaction Listeners ---
    selectMedium.addEventListener("change", (e) => {
        setMedium(e.target.value);
    });

    btnAuto.addEventListener("click", () => {
        state.mode = "auto";
        btnAuto.classList.add("active");
        btnManual.classList.remove("active");
        manualPad.classList.add("disabled");
        addLog("Navigation mode set to: AUTONOMOUS SURVEYING.", "success");
    });

    btnManual.addEventListener("click", () => {
        state.mode = "manual";
        btnManual.classList.add("active");
        btnAuto.classList.remove("active");
        manualPad.classList.remove("disabled");
        addLog("Navigation mode set to: MANUAL PILOT OVERRIDE.", "warning");
    });

    // Key event listeners
    window.addEventListener("keydown", (e) => {
        const k = e.key.toLowerCase();
        if (k in keys || e.key in keys) {
            keys[k] = true;
            keys[e.key] = true;
        }
    });

    window.addEventListener("keyup", (e) => {
        const k = e.key.toLowerCase();
        if (k in keys || e.key in keys) {
            keys[k] = false;
            keys[e.key] = false;
        }
    });

    // Manual Pad Clicks
    const padDirections = {
        "pad-up": { x: 0, y: -1 },
        "pad-down": { x: 0, y: 1 },
        "pad-left": { x: -1, y: 0 },
        "pad-right": { x: 1, y: 0 },
        "pad-center": { x: 0, y: 0 }
    };

    Object.keys(padDirections).forEach(id => {
        const btn = document.getElementById(id);
        btn.addEventListener("mousedown", () => {
            if (state.mode !== "manual") return;
            const dir = padDirections[id];
            if (dir.x === 0 && dir.y === 0) {
                state.velocity.x = 0;
                state.velocity.y = 0;
            } else {
                const config = mediumConfig[state.medium];
                const speedLimit = config.viscosity > 0.8 ? 0.8 : 2.0;
                state.velocity.x += dir.x * speedLimit * 0.8;
                state.velocity.y += dir.y * speedLimit * 0.8;
            }
        });
    });

    // Disperse Payload
    btnDisperseNutrients.addEventListener("click", () => {
        if (state.battery < 5) {
            addLog("Dispenser Fail: Battery critical.", "danger");
            return;
        }
        
        // Spawn golden dispenser particles at robot valves
        const angle = state.currentAngle + Math.PI; // behind the robot
        for (let i = 0; i < 15; i++) {
            const scatterAngle = angle + (Math.random() - 0.5) * 0.8;
            const speed = Math.random() * 2 + 1;
            dispenserParticles.push({
                x: state.position.x - Math.cos(state.currentAngle) * 20,
                y: state.position.y - Math.sin(state.currentAngle) * 20,
                vx: Math.cos(scatterAngle) * speed + state.velocity.x,
                vy: Math.sin(scatterAngle) * speed + state.velocity.y,
                radius: Math.random() * 2 + 1,
                color: "#ffc048",
                life: 1.0,
                decay: Math.random() * 0.02 + 0.015,
                type: "nutrient"
            });
        }
        
        state.pH += 0.05; // Nutrients slightly shift pH up in model
        addLog("Payload: Dispersed yeast nutrients. Bio-activity spiked.", "success");
        state.battery -= 2;
    });

    btnDisperseAlkali.addEventListener("click", () => {
        if (state.battery < 5) {
            addLog("Dispenser Fail: Battery critical.", "danger");
            return;
        }
        
        // Spawn cyan buffer particles
        const angle = state.currentAngle + Math.PI;
        for (let i = 0; i < 15; i++) {
            const scatterAngle = angle + (Math.random() - 0.5) * 0.8;
            const speed = Math.random() * 2 + 1;
            dispenserParticles.push({
                x: state.position.x - Math.cos(state.currentAngle) * 20,
                y: state.position.y - Math.sin(state.currentAngle) * 20,
                vx: Math.cos(scatterAngle) * speed + state.velocity.x,
                vy: Math.sin(scatterAngle) * speed + state.velocity.y,
                radius: Math.random() * 2 + 1,
                color: "#00f0ff",
                life: 1.0,
                decay: Math.random() * 0.02 + 0.015,
                type: "buffer"
            });
        }
        
        state.pH = Math.min(state.pH + 0.28, mediumConfig[state.medium].startPH);
        addLog(`Payload: Released pH buffer (neutralizing alkali). Rescaling local acid levels.`, "warning");
        state.battery -= 3;
    });

    // --- Physics and Animation Loop ---
    let tickCount = 0;
    
    function updatePhysics() {
        tickCount++;
        const config = mediumConfig[state.medium];
        
        // --- 1. Decrement Battery slowly ---
        if (tickCount % 300 === 0 && state.battery > 0) {
            state.battery = Math.max(0, state.battery - 1);
            batteryLevel.textContent = `${state.battery}%`;
        }

        // --- 2. Update robot steering/propulsion ---
        if (state.mode === "manual") {
            // Keyboard Steering
            let fx = 0;
            let fy = 0;
            if (keys.w || keys.ArrowUp) fy -= 1;
            if (keys.s || keys.ArrowDown) fy += 1;
            if (keys.a || keys.ArrowLeft) fx -= 1;
            if (keys.d || keys.ArrowRight) fx += 1;

            if (fx !== 0 || fy !== 0) {
                // Apply force
                const forceMag = config.viscosity > 0.8 ? 0.08 : 0.15;
                state.velocity.x += fx * forceMag;
                state.velocity.y += fy * forceMag;
                state.targetAngle = Math.atan2(fy, fx);
                
                // Cilia frequency matches force
                state.ciliaFreq = 22.0;
            } else {
                state.ciliaFreq = 8.0;
            }
        } else {
            // Autonomous steering behavior: Wander towards nutrient spots
            // Simple wander algorithm
            if (tickCount % 80 === 0) {
                state.targetAngle = Math.random() * Math.PI * 2;
            }
            
            // Search for nearby nutrient particles to steer towards
            let closestNutrient = null;
            let minDist = 120;
            
            particles.forEach(p => {
                if (p.type === "nutrient") {
                    const dx = p.x - state.position.x;
                    const dy = p.y - state.position.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < minDist) {
                        minDist = dist;
                        closestNutrient = p;
                    }
                }
            });

            if (closestNutrient) {
                state.targetAngle = Math.atan2(closestNutrient.y - state.position.y, closestNutrient.x - state.position.x);
                state.ciliaFreq = 18.0;
            } else {
                state.ciliaFreq = 12.0;
            }

            // Apply push force in target direction
            const thrust = config.viscosity > 0.8 ? 0.05 : 0.09;
            state.velocity.x += Math.cos(state.targetAngle) * thrust;
            state.velocity.y += Math.sin(state.targetAngle) * thrust;
        }

        // Apply fluid friction (viscosity)
        const drag = 1 - (config.viscosity * 0.08);
        state.velocity.x *= drag;
        state.velocity.y *= drag;

        // Move robot
        state.position.x += state.velocity.x;
        state.position.y += state.velocity.y;

        // Angle interpolation for smooth turning
        let angleDiff = state.targetAngle - state.currentAngle;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        state.currentAngle += angleDiff * 0.1;

        // Keep robot inside boundary
        const margin = 20;
        if (state.position.x < margin) { state.position.x = margin; state.velocity.x *= -0.5; }
        if (state.position.x > canvas.width - margin) { state.position.x = canvas.width - margin; state.velocity.x *= -0.5; }
        if (state.position.y < margin) { state.position.y = margin; state.velocity.y *= -0.5; }
        if (state.position.y > canvas.height - margin) { state.position.y = canvas.height - margin; state.velocity.y *= -0.5; }

        // --- 3. Update bio-particles ---
        particles.forEach(p => {
            // Apply brownian motion drift
            p.x += p.vx + (Math.random() - 0.5) * 0.15;
            p.y += p.vy + (Math.random() - 0.5) * 0.15;

            // Bounce on canvas borders
            if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
            if (p.y < 0 || p.y > canvas.height) p.vy *= -1;

            // Maintain boundaries
            p.x = Math.max(5, Math.min(canvas.width - 5, p.x));
            p.y = Math.max(5, Math.min(canvas.height - 5, p.y));

            // Collision with robot (eat nutrient particles)
            if (p.type === "nutrient") {
                const rx = p.x - state.position.x;
                const ry = p.y - state.position.y;
                const rdist = Math.sqrt(rx*rx + ry*ry);
                if (rdist < 24) {
                    // Consume nutrient particle
                    p.x = Math.random() * canvas.width;
                    p.y = Math.random() * canvas.height;
                    
                    // Fuel AI fermentation slightly
                    state.ethanol = Math.min(config.maxEthanol, state.ethanol + 0.02);
                    state.co2 = Math.min(config.maxCO2, state.co2 + 0.015);
                    
                    if (state.mode === "auto") {
                        addLog("Target Acquired: Absorbed nutrient hotspot. Metabolic rate enhanced.", "info");
                    }
                }
            }
        });

        // Spawn occasional bubbles rising up
        if (Math.random() < (state.co2 * 0.05 + 0.02)) {
            bubbles.push({
                x: Math.random() * canvas.width,
                y: canvas.height + 10,
                vy: -(Math.random() * 0.8 + 0.4) * (2 - config.viscosity),
                vx: 0,
                radius: Math.random() * 4 + 2,
                wobbleSpeed: Math.random() * 0.1 + 0.05,
                wobbleDistance: Math.random() * 1.5
            });
        }

        // Update bubbles
        bubbles.forEach((b, index) => {
            b.y += b.vy;
            b.vx = Math.sin(b.y * b.wobbleSpeed) * b.wobbleDistance;
            b.x += b.vx;

            // Delete out of bounds
            if (b.y < -10) {
                bubbles.splice(index, 1);
            }
        });

        // Update dispenser payload particles
        dispenserParticles.forEach((dp, index) => {
            dp.x += dp.vx;
            dp.y += dp.vy;
            dp.vx *= 0.95;
            dp.vy *= 0.95;
            dp.life -= dp.decay;
            
            if (dp.life <= 0) {
                dispenserParticles.splice(index, 1);
            }
        });

        // --- 4. Update chemical models ---
        // Slowly ferment over time
        const fermentSpeed = 0.0003 * (2.0 - config.viscosity);
        state.pH = Math.max(config.endPH, state.pH - (fermentSpeed * 1.8));
        state.ethanol = Math.min(config.maxEthanol, state.ethanol + fermentSpeed);
        state.co2 = Math.min(config.maxCO2, state.co2 + (fermentSpeed * 0.9));
        state.depth = 4.2 + Math.sin(tickCount * 0.005) * 0.15; // sloshing depth

        // --- 5. Periodic telemetry log & chart sync ---
        if (tickCount % 200 === 0) {
            addTelemetryDataPoint();
        }

        if (tickCount % 500 === 0) {
            const pHAlert = state.pH < (config.startPH - (config.startPH - config.endPH) * 0.6);
            if (pHAlert && tickCount % 1000 === 0) {
                addLog(`ZymoBrain AI: pH warning, high acidity threshold reached. Recommended: Disperse pH buffer.`, "warning");
            }
        }
    }

    // --- Drawing Functions ---
    function drawRobot() {
        ctx.save();
        ctx.translate(state.position.x, state.position.y);
        ctx.rotate(state.currentAngle);

        // 1. Draw Beating Cilia (wiggly legs on sides)
        ctx.strokeStyle = "rgba(0, 240, 255, 0.4)";
        ctx.lineWidth = 1.5;
        const ciliaCount = 8;
        const phase = (Date.now() / 1000) * state.ciliaFreq * Math.PI * 2;

        for (let side = -1; side <= 1; side += 2) {
            for (let i = 0; i < ciliaCount; i++) {
                // Offset positions along capsule length
                const lx = (i / (ciliaCount - 1)) * 30 - 15;
                const ly = side * 10;
                
                // Calculate wiggle using Sine
                const wiggle = Math.sin(phase + i * 0.6) * 5;
                
                ctx.beginPath();
                ctx.moveTo(lx, ly);
                // Curve away from movement
                ctx.bezierCurveTo(
                    lx - 5, ly + side * 4,
                    lx - 8, ly + side * 8 + wiggle,
                    lx - 12 - Math.abs(state.velocity.x) * 2, ly + side * 12 + wiggle
                );
                ctx.stroke();
            }
        }

        // 2. Draw Robot main capsule body
        ctx.fillStyle = "#1e293b";
        ctx.strokeStyle = "rgba(0, 240, 255, 0.6)";
        ctx.lineWidth = 2.5;
        
        // Draw capsules (rounded rect)
        ctx.beginPath();
        ctx.roundRect(-20, -10, 40, 20, 10);
        ctx.fill();
        ctx.stroke();

        // 3. Draw Chemical Spectrometer Node (front sensor cap)
        ctx.fillStyle = "rgba(0, 240, 255, 0.25)";
        ctx.strokeStyle = varColor("--accent-cyan");
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(20, 0, 8, -Math.PI / 2, Math.PI / 2);
        ctx.fill();
        ctx.stroke();

        // 4. Central Edge AI core (glowing pulse dot)
        const pulse = 0.8 + Math.sin(Date.now() * 0.008) * 0.2;
        ctx.fillStyle = `rgba(191, 85, 236, ${pulse})`;
        ctx.shadowColor = "#bf55ec";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(-2, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0; // reset shadow

        // 5. Back propulsion nozzle / valves
        ctx.fillStyle = "#64748b";
        ctx.fillRect(-23, -4, 4, 8);

        ctx.restore();
    }

    function varColor(cssVarName) {
        // Fallback colors if styling sheets don't parse instantly
        if (cssVarName === "--accent-cyan") return "#00f0ff";
        if (cssVarName === "--accent-green") return "#00ff88";
        if (cssVarName === "--accent-purple") return "#bf55ec";
        return "#ffffff";
    }

    function drawScene() {
        // Clear Canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // --- 1. Draw Grid ---
        ctx.strokeStyle = "rgba(255, 255, 255, 0.02)";
        ctx.lineWidth = 1;
        const gridSize = 40;
        for (let x = 0; x < canvas.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
        for (let y = 0; y < canvas.height; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }

        // --- 2. Draw Bubbles ---
        ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
        ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
        ctx.lineWidth = 1;
        bubbles.forEach(b => {
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        });

        // --- 3. Draw Bio Particles ---
        particles.forEach(p => {
            ctx.fillStyle = p.color;
            if (p.type === "yeast") {
                // Yeast circles with nucleus/vacuole dot
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
                
                // inner nucleus details
                ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
                ctx.beginPath();
                ctx.arc(p.x - p.radius * 0.3, p.y - p.radius * 0.2, p.radius * 0.3, 0, Math.PI * 2);
                ctx.fill();
            } else if (p.type === "bacteria") {
                // Rod shaped bacteria
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle);
                ctx.strokeStyle = p.color;
                ctx.lineWidth = p.radius * 2;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(-p.length/2, 0);
                ctx.lineTo(p.length/2, 0);
                ctx.stroke();
                ctx.restore();
            } else {
                // Nutrient dots
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        // --- 4. Draw Dispenser Payload Particles ---
        dispenserParticles.forEach(dp => {
            ctx.fillStyle = dp.color;
            ctx.shadowColor = dp.color;
            ctx.shadowBlur = 4 * dp.life;
            ctx.beginPath();
            ctx.arc(dp.x, dp.y, dp.radius * dp.life, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        });

        // --- 5. Draw Robot ---
        drawRobot();
    }

    // --- HUD Panel Sync ---
    function updateHUD() {
        const config = mediumConfig[state.medium];
        
        hudTemp.textContent = `${state.temperature.toFixed(1)}°C`;
        hudPH.textContent = state.pH.toFixed(2);
        hudEthanol.textContent = `${state.ethanol.toFixed(2)}%`;
        hudCO2.textContent = `${state.co2.toFixed(2)} atm`;
        hudDepth.textContent = `${state.depth.toFixed(1)} cm`;
        
        // Compute speed in physical pixels/sec
        const currentSpeed = Math.sqrt(state.velocity.x**2 + state.velocity.y**2) * 5; 
        hudSpeed.textContent = `${currentSpeed.toFixed(1)} mm/s`;
        hudCilia.textContent = `${state.ciliaFreq.toFixed(1)} Hz`;

        // Battery Class Update
        if (state.battery < 20) {
            batteryLevel.style.color = "#ff4757";
        } else if (state.battery < 50) {
            batteryLevel.style.color = "#f1c40f";
        } else {
            batteryLevel.style.color = "#00ff88";
        }

        // --- AI Model Predictions logic ---
        const totalProgress = state.elapsedTime / state.totalFermentationTime;
        let phase = "LAG PHASE";
        let action = config.actionLabels[0];
        let peakText = "Calculating...";

        if (state.pH < config.startPH - (config.startPH - config.endPH) * 0.85) {
            phase = "STATIONARY / PEAK";
            action = config.actionLabels[3];
            peakText = "COMPLETED";
        } else if (state.pH < config.startPH - (config.startPH - config.endPH) * 0.40) {
            phase = "LATE LOG PHASE";
            action = config.actionLabels[2];
            
            const hoursLeft = Math.floor((state.totalFermentationTime - state.elapsedTime) / 60);
            const minsLeft = Math.floor((state.totalFermentationTime - state.elapsedTime) % 60);
            const secsLeft = Math.floor(Math.random() * 60);
            peakText = `${hoursLeft.toString().padStart(2, '0')}h ${minsLeft.toString().padStart(2, '0')}m ${secsLeft.toString().padStart(2, '0')}s`;
        } else if (state.pH < config.startPH - (config.startPH - config.endPH) * 0.05) {
            phase = "LOG PHASE (ACTIVE)";
            action = config.actionLabels[1];
            
            const hoursLeft = Math.floor((state.totalFermentationTime * 0.8 - state.elapsedTime) / 60);
            const minsLeft = Math.floor((state.totalFermentationTime * 0.8 - state.elapsedTime) % 60);
            const secsLeft = Math.floor(Math.random() * 60);
            peakText = `${hoursLeft.toString().padStart(2, '0')}h ${minsLeft.toString().padStart(2, '0')}m ${secsLeft.toString().padStart(2, '0')}s`;
        } else {
            phase = "LAG PHASE (STARTING)";
            action = config.actionLabels[0];
            peakText = "06h 15m 00s";
        }

        phaseLbl.textContent = phase;
        peakTimer.textContent = peakText;
        actionLbl.textContent = action;
        
        // Color matching for action status
        if (phase.includes("LAG")) {
            phaseLbl.className = "stat-val warning-text";
        } else if (phase.includes("LOG")) {
            phaseLbl.className = "stat-val highlighting";
        } else {
            phaseLbl.className = "stat-val text-cyan";
        }
    }

    // --- Main Simulator Tick ---
    function loop() {
        if (state.running) {
            updatePhysics();
            drawScene();
            updateHUD();
        }
        requestAnimationFrame(loop);
    }

    // Initialize Simulator
    setMedium("sourdough");
    loop();
});
