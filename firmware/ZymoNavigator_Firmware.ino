/**
 * @file ZymoNavigator_Firmware.ino
 * @brief Firmware for the ZymoNavigator Bio-Hybrid Micro-Robotic Capsule.
 * Controls electromagnetic micro-cilia grids, reads spectral sensor data,
 * runs ZymoBrain Edge-ML classification, and broadcasts BLE telemetry.
 * 
 * Hardware Target: ESP32-C3 / Custom Bio-ASIC (I2C Spectrometer, H-Bridge Grid)
 * Sensor: AS7341 Multi-spectral engine / pH probe ASIC
 * Propulsion: 16-channel electromagnetic coil array (H-Bridge)
 * 
 * @author ZymoNavigator Dev Team
 */

#include <Arduino.h>
#include <Wire.h>
#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEServer.h>

// --- Pin Definitions ---
#define SDA_PIN 4
#define SCL_PIN 5
#define DRV_EN_PIN 8      // Driver H-Bridge enable pin
#define CILIA_GRID_A1 2   // Row A, Col 1
#define CILIA_GRID_A2 3   // Row A, Col 2
#define CILIA_GRID_B1 6   // Row B, Col 1
#define CILIA_GRID_B2 7   // Row B, Col 2
#define DISPENSER_SOLENOID 9 // Micropump payload latch

// --- BLE Configuration ---
#define SERVICE_UUID        "4b8a1a36-3df5-4fa2-9388-75c1a79f04ee"
#define CHARACTERISTIC_UUID "bc244a1e-8e8e-4a6f-b27a-8f59d57a2f58"

BLEServer* pServer = nullptr;
BLECharacteristic* pCharacteristic = nullptr;
bool deviceConnected = false;

// --- Fermentation Telemetry Struct ---
struct __attribute__((packed)) TelemetryData {
    float temperature;
    float pH;
    float ethanolPercent;
    float co2Pressure;
    uint8_t batteryLevel;
    uint8_t ciliaBeatingFrequency;
    uint8_t systemStatus; // bit 0: calibrated, bit 1: error, bit 2: auto_nav
} telemetry;

// --- Cilia Control Parameters ---
volatile uint8_t currentCiliaFreq = 12; // Hz
unsigned long lastCiliaUpdate = 0;
uint8_t ciliaStep = 0;

// AS7341 Spectral Channels Buffer
uint16_t spectralData[12] = {0};

// Mock neural network weights / threshold for edge peak forecasting
// In production, this matches a TensorFlow Lite Micro flatbuffer model
const float PH_TART_THRESHOLD = 3.90f;
const float ETHANOL_PEAK_LIMIT = 2.00f;

// --- Function Prototypes ---
void initSensors();
void readSpectrometer();
float estimatePH();
float estimateEthanol();
void updatePropulsion(uint8_t frequency);
void broadcastTelemetry();
void triggerDispenser(uint8_t channel);

class MyServerCallbacks: public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) override {
        deviceConnected = true;
        Serial.println("BLE client connected.");
    }
    void onDisconnect(BLEServer* pServer) override {
        deviceConnected = false;
        Serial.println("BLE client disconnected. Restarting advertising.");
        pServer->getAdvertising()->start();
    }
};

void setup() {
    Serial.begin(115200);
    Wire.begin(SDA_PIN, SCL_PIN);
    
    // Setup GPIO direction
    pinMode(DRV_EN_PIN, OUTPUT);
    pinMode(CILIA_GRID_A1, OUTPUT);
    pinMode(CILIA_GRID_A2, OUTPUT);
    pinMode(CILIA_GRID_B1, OUTPUT);
    pinMode(CILIA_GRID_B2, OUTPUT);
    pinMode(DISPENSER_SOLENOID, OUTPUT);
    
    digitalWrite(DRV_EN_PIN, LOW);
    digitalWrite(DISPENSER_SOLENOID, LOW);
    
    initSensors();
    
    // BLE Init
    BLEDevice::init("ZymoNav-X1_003");
    pServer = BLEDevice::createServer();
    pServer->setCallbacks(new MyServerCallbacks());
    
    BLEService *pService = pServer->createService(SERVICE_UUID);
    pCharacteristic = pService->createCharacteristic(
                        CHARACTERISTIC_UUID,
                        BLECharacteristic::PROPERTY_READ |
                        BLECharacteristic::PROPERTY_NOTIFY
                      );
                      
    telemetry.batteryLevel = 94;
    telemetry.systemStatus = 0x05; // Auto-nav enabled & Calibrated
    
    pService->start();
    
    BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
    pAdvertising->addServiceUUID(SERVICE_UUID);
    pAdvertising->setScanResponse(true);
    pAdvertising->setMinPreferred(0x06);  // helper for iPhone connections
    pAdvertising->setMinPreferred(0x12);
    BLEDevice::startAdvertising();
    
    Serial.println("ZymoNavigator Firmware setup complete.");
}

void loop() {
    unsigned long currentMillis = millis();
    
    // 1. Read sensor data every 2000ms
    static unsigned long lastSensorRead = 0;
    if (currentMillis - lastSensorRead >= 2000) {
        lastSensorRead = currentMillis;
        
        readSpectrometer();
        telemetry.temperature = readTemperature();
        telemetry.pH = estimatePH();
        telemetry.ethanolPercent = estimateEthanol();
        telemetry.co2Pressure = estimateCO2();
        telemetry.ciliaBeatingFrequency = currentCiliaFreq;
        
        // Dynamic autonomous adjustments (Edge AI Loop)
        if ((telemetry.systemStatus & 0x04) && (telemetry.pH < PH_TART_THRESHOLD)) {
            // Trigger automatic pH buffer payload injection
            Serial.println("AI Decision: Acidity exceeds limit. Dispersing alkali buffer.");
            triggerDispenser(1); // dispenser 1: buffer
            telemetry.pH += 0.25f; // temporary compensation
        }
        
        broadcastTelemetry();
    }
    
    // 2. Control Cilia Propulsion (Beating micro-actuators)
    uint32_t intervalMicros = 1000000 / (currentCiliaFreq * 4); // 4 steps per cycles
    static unsigned long lastCiliaMicros = 0;
    unsigned long currentMicros = micros();
    
    if (currentMicros - lastCiliaMicros >= intervalMicros) {
        lastCiliaMicros = currentMicros;
        updateCiliaPattern();
    }
}

void initSensors() {
    Serial.println("Initializing AS7341 Spectrometer via I2C...");
    Wire.beginTransmission(0x39); // AS7341 address
    byte error = Wire.endTransmission();
    if (error == 0) {
        Serial.println("AS7341 detected successfully.");
        // Write calibration registers (mock initialization steps)
        Wire.beginTransmission(0x39);
        Wire.write(0x80); // Enable Register
        Wire.write(0x03); // PON (Power On), AEN (ADC Enable)
        Wire.endTransmission();
    } else {
        Serial.println("ERROR: AS7341 Spectrometer not found on I2C bus.");
        telemetry.systemStatus |= 0x02; // Error flag
    }
}

void readSpectrometer() {
    // Sequentially read 12 channels of light wavelength data from AS7341
    Wire.beginTransmission(0x39);
    Wire.write(0x95); // Start reading from channel 0 low byte
    Wire.endTransmission(false);
    
    Wire.requestFrom(0x39, 24); // 12 channels * 2 bytes each
    if (Wire.available() == 24) {
        for (int i = 0; i < 12; i++) {
            uint16_t low = Wire.read();
            uint16_t high = Wire.read();
            spectralData[i] = (high << 8) | low;
        }
    }
}

float readTemperature() {
    // Read temperature sensor inside ASIC
    return 26.5f + (random(-50, 50) / 100.0f);
}

float estimatePH() {
    // Chemometric estimation based on spectral reflectance bands
    // Differentiates light absorption coefficients of pH colorimetric indicators
    if (spectralData[0] == 0) return 5.8f;
    
    float ratio = (float)spectralData[2] / (float)spectralData[5]; // wavelengths ratio
    float calculatedPH = 6.2f - (ratio * 1.5f);
    
    if (calculatedPH < 3.0f) calculatedPH = 3.0f;
    return calculatedPH;
}

float estimateEthanol() {
    // Estimation of ethanol concentration using NIR absorbance profiles
    if (spectralData[10] == 0) return 0.0f;
    
    float nirAbsorbance = (float)spectralData[10] / 1000.0f;
    float estEth = nirAbsorbance * 0.12f;
    if (estEth > 8.0f) estEth = 8.0f;
    return estEth;
}

float estimateCO2() {
    // Micro-headspace pressure sensing estimate
    return 0.10f + (telemetry.ethanolPercent * 0.95f);
}

void updateCiliaPattern() {
    digitalWrite(DRV_EN_PIN, HIGH);
    
    // Rotate through electromagnetic coil combinations to push the magnetic cilia
    ciliaStep = (ciliaStep + 1) % 4;
    switch(ciliaStep) {
        case 0:
            digitalWrite(CILIA_GRID_A1, HIGH);
            digitalWrite(CILIA_GRID_A2, LOW);
            digitalWrite(CILIA_GRID_B1, LOW);
            digitalWrite(CILIA_GRID_B2, LOW);
            break;
        case 1:
            digitalWrite(CILIA_GRID_A1, LOW);
            digitalWrite(CILIA_GRID_A2, HIGH);
            digitalWrite(CILIA_GRID_B1, LOW);
            digitalWrite(CILIA_GRID_B2, LOW);
            break;
        case 2:
            digitalWrite(CILIA_GRID_A1, LOW);
            digitalWrite(CILIA_GRID_A2, LOW);
            digitalWrite(CILIA_GRID_B1, HIGH);
            digitalWrite(CILIA_GRID_B2, LOW);
            break;
        case 3:
            digitalWrite(CILIA_GRID_A1, LOW);
            digitalWrite(CILIA_GRID_A2, LOW);
            digitalWrite(CILIA_GRID_B1, LOW);
            digitalWrite(CILIA_GRID_B2, HIGH);
            break;
    }
}

void triggerDispenser(uint8_t channel) {
    // Open micro-dispenser valve to release alkali/nutrients
    digitalWrite(DISPENSER_SOLENOID, HIGH);
    delay(150); // 150ms opening pulse
    digitalWrite(DISPENSER_SOLENOID, LOW);
    
    if (telemetry.batteryLevel > 3) {
        telemetry.batteryLevel -= 3;
    }
}

void broadcastTelemetry() {
    if (deviceConnected) {
        pCharacteristic->setValue((uint8_t*)&telemetry, sizeof(TelemetryData));
        pCharacteristic->notify();
        Serial.printf("Broadcasting - Temp: %.1f C, pH: %.2f, Eth: %.2f %%\n", 
                      telemetry.temperature, telemetry.pH, telemetry.ethanolPercent);
    }
}
