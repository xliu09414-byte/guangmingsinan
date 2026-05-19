// ======================
// 1. 蓝牙底层
// ======================
#include "esp_bt.h"
#include "esp_bt_main.h"
#include "esp_gap_ble_api.h"
#include "esp_gatt_common_api.h"

#define CAMERA_MODEL_XIAO_ESP32S3

#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEServer.h>
#include <BLE2902.h>
#include "esp_camera.h"
#include "camera_pins.h"
#include <Adafruit_GFX.h>
#include <Adafruit_ST7789.h>
#include <SPI.h>

// ======================
// 2. 引脚定义
// ======================
#define TFT_CS    4    
#define TFT_RST   1    
#define TFT_DC    2    
#define TFT_MOSI  9    
#define TFT_SCLK  7    
#define TFT_BLK   43   

Adafruit_ST7789 tft = Adafruit_ST7789(TFT_CS, TFT_DC, TFT_RST);

// BLE UUID
static BLEUUID serviceUUID("19B10000-E8F2-537E-4F6C-D104768A1214");
static BLEUUID photoDataUUID("19B10005-E8F2-537E-4F6C-D104768A1214");
static BLEUUID photoControlUUID("19B10006-E8F2-537E-4F6C-D104768A1214");
static BLEUUID textDisplayUUID("19B10007-E8F2-537E-4F6C-D104768A1214");

BLECharacteristic *photoDataCharacteristic;
BLECharacteristic *photoControlCharacteristic;
BLECharacteristic *textDisplayCharacteristic;

// ======================
// 3. 全局状态
// ======================
bool connected = false;
bool isCapturingPhotos = false;
unsigned long lastCaptureTime = 0;
int captureInterval = 0;

char pendingText[100] = ""; // 👈 默认为空，不显示 Ready
volatile bool hasNewText = false;

// ======================
// 4. 增强显示函数（大字居中）
// ======================
void updateDisplay() {
    tft.fillScreen(ST77XX_BLACK);
    
    int len = strlen(pendingText);
    if (len == 0) return;

    // 根据长度自动调整字号：词越短字越大
    int fontSize = (len > 8) ? 4 : 5; 
    
    // 计算粗略居中位置 (240x240 屏幕)
    int charWidth = fontSize * 6;
    int x = (240 - (len * charWidth)) / 2;
    if (x < 5) x = 5;

    tft.setCursor(x, 100); 
    tft.setTextColor(ST77XX_GREEN); // AI文字用绿色
    tft.setTextSize(fontSize);
    tft.println(pendingText);
}

// ======================
// 5. 回调函数优化
// ======================
class TextDisplayCallback : public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic *c) override {
        std::string value = c->getValue();
        if (value.length() > 0) {
            int len = value.length();
            if (len > 99) len = 99;
            memcpy(pendingText, value.c_str(), len);
            pendingText[len] = '\0';
            hasNewText = true; // 触发刷屏
        }
    }
};

class PhotoControlCallback : public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic *c) override {
        if (c->getLength() == 1) {
            int8_t val = c->getData()[0];
            if (val == 5) {
                isCapturingPhotos = true;
                captureInterval = 5000;
                // 👈 删除了 strcpy(pendingText, "Cam ON");
            } else if (val == 0) {
                isCapturingPhotos = false;
            }
        }
    }
};

class ServerHandler : public BLEServerCallbacks {
    void onConnect(BLEServer *) override { connected = true; }
    void onDisconnect(BLEServer *) override {
        connected = false;
        BLEDevice::startAdvertising();
    }
};

// ======================
// 6. 初始化函数
// ======================
void configure_camera() {
    camera_config_t config;
    config.ledc_channel = LEDC_CHANNEL_0;
    config.ledc_timer   = LEDC_TIMER_0;
    config.pin_d0 = Y2_GPIO_NUM;  config.pin_d1 = Y3_GPIO_NUM;
    config.pin_d2 = Y4_GPIO_NUM;  config.pin_d3 = Y5_GPIO_NUM;
    config.pin_d4 = Y6_GPIO_NUM;  config.pin_d5 = Y7_GPIO_NUM;
    config.pin_d6 = Y8_GPIO_NUM;  config.pin_d7 = Y9_GPIO_NUM;
    config.pin_xclk = XCLK_GPIO_NUM;
    config.pin_pclk = PCLK_GPIO_NUM;
    config.pin_vsync = VSYNC_GPIO_NUM;
    config.pin_href  = HREF_GPIO_NUM;
    config.pin_sscb_sda = SIOD_GPIO_NUM;
    config.pin_sscb_scl = SIOC_GPIO_NUM;
    config.pin_pwdn = PWDN_GPIO_NUM;
    config.pin_reset = RESET_GPIO_NUM;
    config.xclk_freq_hz = 20000000;

    // 👈 关键修改：从 UXGA 降为 VGA (640x480)
    // UXGA (200万像素) 传输太慢会堵塞蓝牙导致文字收不到
    config.frame_size = FRAMESIZE_VGA; 
    config.pixel_format = PIXFORMAT_JPEG;
    config.fb_count = 1;
    config.jpeg_quality = 12;
    config.fb_location = CAMERA_FB_IN_PSRAM;

    if (esp_camera_init(&config) != ESP_OK) {
        tft.println("Cam Fail");
    }
}

void configure_ble() {
    BLEDevice::init("OpenGlass");
    BLEDevice::setMTU(517); // 👈 调高MTU，确保长单词不丢包
    
    BLEServer *server = BLEDevice::createServer();
    server->setCallbacks(new ServerHandler());

    BLEService *service = server->createService(serviceUUID);
    photoDataCharacteristic = service->createCharacteristic(photoDataUUID, BLECharacteristic::PROPERTY_NOTIFY);
    photoDataCharacteristic->addDescriptor(new BLE2902());

    photoControlCharacteristic = service->createCharacteristic(photoControlUUID, BLECharacteristic::PROPERTY_WRITE);
    photoControlCharacteristic->setCallbacks(new PhotoControlCallback());

    textDisplayCharacteristic = service->createCharacteristic(textDisplayUUID, BLECharacteristic::PROPERTY_WRITE);
    textDisplayCharacteristic->setCallbacks(new TextDisplayCallback());

    service->start();
    BLEAdvertising *adv = BLEDevice::getAdvertising();
    adv->addServiceUUID(serviceUUID);
    adv->setScanResponse(true);
    BLEDevice::startAdvertising();
}

// ======================
// 7. Setup & Loop
// ======================
uint8_t *s_compressed_frame_2 = nullptr;

void setup() {
    Serial.begin(115200);
    s_compressed_frame_2 = (uint8_t *)malloc(250);

    pinMode(TFT_BLK, OUTPUT);
    digitalWrite(TFT_BLK, HIGH);

    SPI.begin(TFT_SCLK, -1, TFT_MOSI, TFT_CS);
    tft.init(240, 240);
    tft.setRotation(2);
    tft.fillScreen(ST77XX_BLACK);
    
    // 初始显示
    tft.setTextColor(ST77XX_WHITE);
    tft.setTextSize(3);
    tft.setCursor(30, 100);
    tft.println("OpenGlass");

    configure_camera();
    configure_ble();
}

camera_fb_t *fb = nullptr;
size_t sent_photo_bytes = 0;
size_t sent_photo_frames = 0;
bool photoDataUploading = false;

void loop() {
    // 👈 关键逻辑修改：只要收到AI文字，立刻强制刷新，不看是否在传图
    if (hasNewText) {
        updateDisplay();
        hasNewText = false;
    }

    unsigned long now = millis();

    // 拍照逻辑
    if (isCapturingPhotos && connected && !photoDataUploading &&
        now - lastCaptureTime > (unsigned long)captureInterval) {
        if (fb) esp_camera_fb_return(fb);
        fb = esp_camera_fb_get();
        if (fb) {
            photoDataUploading = true;
            sent_photo_bytes = 0;
            sent_photo_frames = 0;
            lastCaptureTime = now;
        }
    }

    // 图片传输逻辑
    if (photoDataUploading && fb) {
        size_t remaining = fb->len - sent_photo_bytes;
        if (remaining > 0) {
            size_t to_copy = remaining > 200 ? 200 : remaining;
            s_compressed_frame_2[0] = sent_photo_frames & 0xFF;
            s_compressed_frame_2[1] = (sent_photo_frames >> 8) & 0xFF;
            memcpy(&s_compressed_frame_2[2], &fb->buf[sent_photo_bytes], to_copy);

            photoDataCharacteristic->setValue(s_compressed_frame_2, to_copy + 2);
            photoDataCharacteristic->notify();

            sent_photo_bytes += to_copy;
            sent_photo_frames++;
        } else {
            // 发送结束标识
            s_compressed_frame_2[0] = 0xFF; s_compressed_frame_2[1] = 0xFF;
            photoDataCharacteristic->setValue(s_compressed_frame_2, 2);
            photoDataCharacteristic->notify();
            photoDataUploading = false;
        }
    }
    delay(1); 
}