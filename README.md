# 🧬 ZymoNavigator

> **The World's First Autonomous AI-Driven Fermentation Micro-Robot**

ZymoNavigator is a revolutionary, food-safe bio-hybrid micro-robotic capsule that swims inside fermenting mediums (sourdough starter, kombucha, craft beer, yogurt) to monitor, optimize, and steer biological fermentation paths in real-time. 

Using an array of **electromagnetic micro-cilia**, a **12-channel multispectral scanner**, and an on-board **ZymoBrain™ Edge AI system**, ZymoNavigator navigates viscous doughs and fluids, maps yeast metabolic hotspots, and dynamically dispenses nutrient or pH-buffer corrective payloads.

---

## 🚀 Key Features

*   **Active Navigation (Auto-Nav):** Autonomous wandering behavior that steers the capsule to low-temperature zones or high-sugar clusters using electromagnetic cilia.
*   **Spectroscopic Chemometrics:** Scans colorimetric indicators and NIR absorption bands to calculate pH, ethanol concentration, and carbon dioxide pressure in real-time.
*   **ZymoBrain™ Edge AI:** Runs a quantized multi-task deep neural network directly on a custom ESP32-C3 microcontroller, classifying fermentation phases and predicting time-to-peak.
*   **Active Dispensers:** On-capsule micro-valves containing concentrated nutrients (to boost yeast activity) or alkali buffers (to balance pH).
*   **Wireless Inductive HUD:** Wirelessly transmits high-frequency telemetry through glass and clay vessels to a glassmorphic user dashboard.

---

## 📐 Hardware Architecture

```
                 +-----------------------------------+
                 |     Inductive Charging Coil       |
                 +-----------------------------------+
                                   |
 +---------------+       +-------------------+       +--------------------+
 | 12-Ch Spectral| ----> |     ESP32-C3      | <---> | 16-Electromagnet   |
 | Sensor (AS734)|       |  (ZymoBrain AI)   |       | Cilia Array Grid   |
 +---------------+       +-------------------+       +--------------------+
                                   |
                         +-------------------+       +--------------------+
                         | Micro-Dispenser   | <---> | BLE Telemetry      |
                         | (Nutrient/Alkali) |       | Transmitter (HUD)  |
                         +-------------------+       +--------------------+
```

*   **Micro-Cilia Propulsion:** 16 hair-like cilia coated in bio-compatible magnetic elastomer, actuated sequentially by a micro-electromagnet grid to crawl or swim.
*   **Bio-compatible Shell:** Hermetically sealed, food-grade glass-polymer shell (22mm x 10mm).
*   **Payload Delivery:** Two micro-chambers with low-voltage electrostatic latch gates.

---

## 💻 Project Structure

```
ZymoNavigator/
├── .github/
│   └── workflows/
│       └── build.yml               # GitHub Actions CI validation pipeline
├── firmware/
│   ├── ZymoNavigator_Firmware.ino  # ESP32 C++ Arduino Core device firmware
│   └── ZymoBrain_Weights.h         # Auto-generated neural network weights
├── models/
│   └── train_fermentation.py       # PyTorch multi-task chemometric training code
├── simulation/
│   ├── index.html                  # Dashboard GUI & Telemetry HUD
│   ├── styles.css                  # Glassmorphic cybernetic styling sheet
│   └── app.js                      # Particle physics and steering simulation engine
├── .gitignore
├── LICENSE                         # MIT License
└── README.md                       # This documentation
```

---

## ⚡ Quickstart

### 1. Launch the Interactive Simulator Dashboard
You can run the interactive simulation locally inside your browser to see the ZymoNavigator swimming inside yeast cells, bacteria, and carbon dioxide bubbles:
1. Open the [simulation/index.html](file:///C:/Users/LOQ/ZymoNavigator/simulation/index.html) file in any modern web browser.
2. Select your fermentation medium (e.g., Sourdough, Kombucha, or Craft Beer).
3. Toggle between **AUTO-NAV** (wandering & seeking sugar) or **MANUAL** (steer using keyboard `W`, `A`, `S`, `D` or Arrow keys).
4. Click **Disperse Nutrients** or **Adjust pH Buffer** to see the micro-valves release particles and stabilize parameters in real-time.

### 2. Train the ZymoBrain AI Model
If you want to re-train the edge machine learning model and regenerate the C++ weights header for the firmware:
1. Ensure Python 3.x, `numpy`, and `pytorch` are installed:
   ```bash
   pip install numpy torch
   ```
2. Navigate to the `models` directory and run:
   ```bash
   python train_fermentation.py
   ```
3. This will output training metrics and generate `firmware/ZymoBrain_Weights.h` automatically.

### 3. Flash the Firmware
Open `firmware/ZymoNavigator_Firmware.ino` using the Arduino IDE or PlatformIO, install the Espressif ESP32 board library, and flash the code to your target microcontroller.

---

## 📜 License

Distributed under the MIT License. See [LICENSE](file:///C:/Users/LOQ/ZymoNavigator/LICENSE) for more information.
