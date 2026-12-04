#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>

constexpr char DEVICE_NAME[] = "ROBOT-01";
constexpr char SERVICE_UUID[] = "eb57d37a-c87e-4d6a-ad40-71f4290f9763";
constexpr char COMMAND_UUID[] = "eb57d37b-c87e-4d6a-ad40-71f4290f9763";
constexpr uint32_t WATCHDOG_MS = 450;
constexpr uint32_t GRIP_MS = 300;

enum Action : uint8_t { STOP, FWD, BACK, LEFT, RIGHT, GRIP_OPEN, GRIP_CLOSE };
constexpr uint8_t LED_PINS[] = {33, 25, 26, 27, 32, 18, 19};
constexpr const char* LABELS[] = {"STOP", "FWD", "BACK", "LEFT", "RIGHT", "GRIP_OPEN", "GRIP_CLOSE"};

portMUX_TYPE stateLock = portMUX_INITIALIZER_UNLOCKED;
Action requested = STOP;
uint32_t lastCommand = 0;
bool connected = false;
bool advertiseAgain = false;

class ConnectionCallbacks : public BLEServerCallbacks {
    void onConnect(BLEServer*) override {
        portENTER_CRITICAL(&stateLock);
        connected = true;
        requested = STOP;
        portEXIT_CRITICAL(&stateLock);
    }

    void onDisconnect(BLEServer*) override {
        portENTER_CRITICAL(&stateLock);
        connected = false;
        requested = STOP;
        advertiseAgain = true;
        portEXIT_CRITICAL(&stateLock);
    }
};

class CommandCallbacks : public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic* characteristic) override {
        const String value = characteristic->getValue();
        Action action = STOP;
        for (uint8_t i = FWD; i <= GRIP_CLOSE; ++i) {
            if (value == LABELS[i]) {
                action = static_cast<Action>(i);
                break;
            }
        }
        const uint32_t receivedAt = millis();
        portENTER_CRITICAL(&stateLock);
        if (connected) {
            requested = action;
            lastCommand = receivedAt;
        }
        portEXIT_CRITICAL(&stateLock);
    }
};

void show(Action action) {
    for (uint8_t pin : LED_PINS) digitalWrite(pin, LOW);
    digitalWrite(LED_PINS[action], HIGH);
}

void setup() {
    for (uint8_t pin : LED_PINS) pinMode(pin, OUTPUT);
    show(STOP);
    BLEDevice::init(DEVICE_NAME);
    BLEServer* server = BLEDevice::createServer();
    server->setCallbacks(new ConnectionCallbacks());
    BLEService* service = server->createService(SERVICE_UUID);
    BLECharacteristic* receiver = service->createCharacteristic(COMMAND_UUID, BLECharacteristic::PROPERTY_WRITE);
    receiver->setCallbacks(new CommandCallbacks());
    service->start();
    BLEAdvertising* advertising = BLEDevice::getAdvertising();
    advertising->addServiceUUID(SERVICE_UUID);
    advertising->setScanResponse(true);
    advertising->start();
}

void loop() {
    static Action showing = STOP;
    portENTER_CRITICAL(&stateLock);
    const uint32_t elapsed = millis() - lastCommand;
    const uint32_t limit = requested >= GRIP_OPEN ? GRIP_MS : WATCHDOG_MS;
    if (!connected || elapsed >= limit) requested = STOP;
    const Action action = requested;
    const bool restart = advertiseAgain;
    advertiseAgain = false;
    portEXIT_CRITICAL(&stateLock);
    if (action != showing) {
        show(action);
        showing = action;
    }
    if (restart) BLEDevice::startAdvertising();
    delay(5);
}
