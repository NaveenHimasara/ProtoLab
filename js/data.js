/* ProtoLab shop data. This is the only file you edit day to day. */

const SHOP = {
  phone: "(+94) 71 361 0291",
  email: "sample@gmail.com",
  address: "",    // shown in the footer
  map: "",        // Google Maps link for "Store Location"
  hours: "Weekdays 9:30 AM to 6:30 PM | Saturday 10:00 AM to 5:00 PM",
  days: [["Monday to Friday", "9:30 AM to 6:30 PM"], ["Saturday", "10:00 AM to 5:00 PM"]],  // shown in the footer
  // Full page links. An empty one shows its icon without a link during the test stage and is hidden after it.
  social: {facebook: "", instagram: "", youtube: "", x: ""},
  cards: true,    // Visa and Mastercard logos in the footer. Set false if you do not take cards.
  freeDelivery: 25000,  // rupees
  courier: 450,   // SAMPLE: courier fee in rupees, for orders under freeDelivery
  bank: {bank: "", branch: "", name: "", number: ""},  // shown at checkout for bank transfers. Empty lines say "Will be added soon".
  accounts: "https://hgnhimasara.tail9f2b5a.ts.net:10000/protolab",   // address of the customer account server (server/accounts.py). Empty: accounts are closed.
  stock: 50,      // SAMPLE: shown for every product that has no stock number of its own
  preview: true   // true shows the "sample prices" notice. Set false when prices are real.
};

/* The buttons under the search box, in order */
const CATEGORIES = [
  ["micro", "Microcontrollers"], ["motors", "Motors"], ["modules", "Modules"], ["cables", "Cables & Connectors"], ["sensors", "Sensors"], ["cnc", "CNC Parts"],
  ["power", "Power"], ["drivers", "Drivers"], ["semis", "Semiconductors"], ["tools", "Tools"], ["batteries", "Batteries"]
];

/* What the front page shows, by product id */
const POPULAR = ["esp32s3", "uno", "hcsr04", "sg90", "oled", "relay", "l298n", "dht22", "nema17"];
const NEW_ARRIVALS = ["esp32s3", "oled", "a4988", "mg996r", "dht22", "led", "l298n", "mpu6050", "pico", "to220", "leadscrew", "relay", "batt9v", "lcd", "coupler", "dip28", "sg90", "terminal", "seg7", "meter", "to92"];
const RESTOCK = ["uno", "hcsr04", "nema17", "res1", "esp8266", "cell", "tp4056", "buck", "jumpers", "ecap", "nano", "lm8uu", "breadboard", "iron"];

/* cat: one or more category keys, separated by a space.
   pack: true for items sold as a pack, so "10 resistors" in a pasted list adds one pack, not ten.
   price: rupees.
   stock: optional, how many you have. 0 shows "Out of stock".
   full: optional, a longer name for the product page.
   The description and specifications are in js/details.js.
   photo: optional, e.g. "photos/uno.jpg". Without it the picture img/<id>.webp is used. */
const PRODUCTS = [
  {id:"uno", cat:"micro", name:"Uno R3 board with USB cable", price:1950, spec:"ATmega328P, 5 V, 14 digital pins", tags:"arduino uno r3 atmega328", info:"The usual first board. Runs from USB or a 7 to 12 V supply and fits standard Uno shields.", with:["breadboard","jumpers","hcsr04"]},
  {id:"nano", cat:"micro", name:"Nano V3 board", price:1050, spec:"ATmega328P, 5 V, fits a breadboard", tags:"arduino nano v3 ch340", info:"The same chip as the Uno in a board small enough to sit on a breadboard.", with:["breadboard","jumpers","oled"]},
  {id:"esp32", cat:"micro", name:"ESP32 dev board, 30 pin", price:1380, spec:"Wi-Fi and Bluetooth, 3.3 V, dual core", tags:"esp32 devkit wroom wifi bluetooth nodemcu32", info:"Wi-Fi and Bluetooth on one board. Its pins are 3.3 V, so check any 5 V sensor before you connect it.", with:["dht22","oled","breadboard"]},
  {id:"esp8266", cat:"micro", name:"NodeMCU ESP8266", price:1150, spec:"Wi-Fi, 3.3 V, USB", tags:"esp8266 nodemcu wifi 8266", info:"A low-cost way to put one switch or one sensor on Wi-Fi.", with:["relay","dht22","jumpers"]},
  {id:"pico", cat:"micro", name:"Raspberry Pi Pico", price:1650, spec:"RP2040, 3.3 V, MicroPython or C", tags:"raspberry pi pico rp2040", info:"A dual-core microcontroller that works well with MicroPython.", with:["breadboard","jumpers","oled"]},

  {id:"hcsr04", cat:"sensors", name:"HC-SR04 ultrasonic sensor", price:320, spec:"Distance, 2 to 400 cm, 5 V", tags:"hcsr04 hc sr04 ultrasonic distance sonar", info:"Measures distance with sound. Use a voltage divider on Echo with a 3.3 V board.", with:["uno","sg90","chassis"]},
  {id:"dht22", cat:"sensors", name:"DHT22 temperature and humidity", price:480, spec:"-40 to 80 °C, 0 to 100 % RH", tags:"dht22 am2302 temperature humidity", info:"One data wire for temperature and humidity. Read it no faster than once every 2 seconds.", with:["esp32","oled","breadboard"]},
  {id:"pir", cat:"sensors", name:"HC-SR501 motion sensor", price:280, spec:"PIR, up to 7 m, adjustable delay", tags:"pir hcsr501 sr501 motion", info:"Goes high when a person moves in front of it. Sensitivity and hold time are set with two trimmers.", with:["nano","relay","jumpers"]},
  {id:"soil", cat:"sensors", name:"Soil moisture sensor", price:190, spec:"Analog and digital output", tags:"soil moisture plant water", info:"A two-prong probe with a small comparator board. Power it only while reading and the probe lasts longer.", with:["nano","pump","relay"]},
  {id:"mpu6050", cat:"sensors", name:"MPU6050 gyro and accelerometer", price:450, spec:"6 axis, I2C", tags:"mpu6050 gyro accelerometer imu gy521 gy 521", info:"Six-axis motion sensing over I2C for balancing robots, drones and wearables.", with:["esp32","uno","jumpers"]},

  {id:"sg90", cat:"motors", name:"SG90 micro servo", price:390, spec:"9 g, 180°, 4.8 V", tags:"sg90 servo micro 9g", info:"A light plastic-gear servo for pointing a sensor or moving a small flap.", with:["uno","hcsr04","buck"]},
  {id:"mg996r", cat:"motors", name:"MG996R metal gear servo", price:1450, spec:"High torque, 4.8 to 7.2 V", tags:"mg996r servo metal gear torque", info:"For arms and legs that carry weight. Give it its own supply; a board's 5 V pin cannot power it.", with:["buck","cell","uno"]},
  {id:"tt", cat:"motors", name:"Gear motor with wheel", price:340, spec:"TT motor, 3 to 6 V, 65 mm wheel", tags:"tt gear motor wheel dc yellow", info:"The yellow motor and wheel found on most small robot cars.", with:["l298n","chassis","cell"]},
  {id:"nema17", cat:"motors cnc", name:"NEMA 17 stepper motor", price:2850, spec:"1.8° per step, 5 mm shaft", tags:"nema17 nema 17 stepper motor cnc 3d printer", info:"The standard motor in 3D printers and small CNC machines. Needs a stepper driver.", with:["buck","jumpers"]},
  {id:"chassis", cat:"motors", name:"2-wheel robot car chassis", price:1200, spec:"Plate, 2 motors, 2 wheels, caster", tags:"robot car chassis 2wd smart", info:"A clear plate with two gear motors, two wheels, a caster and screws.", with:["l298n","uno","hcsr04"]},
  {id:"l298n", cat:"drivers", name:"L298N motor driver", price:520, spec:"2 DC motors or 1 stepper, 2 A", tags:"l298n l298 motor driver h bridge", info:"Drives two DC motors in both directions with speed control.", with:["chassis","tt","cell"]},

  {id:"cell", cat:"batteries", name:"18650 lithium cell", price:650, spec:"3.7 V, rechargeable", tags:"18650 lithium battery cell li ion", info:"Charge it only with a lithium charger, and never short the ends.", with:["tp4056","buck"]},
  {id:"tp4056", cat:"power batteries", name:"TP4056 lithium charger", price:90, spec:"1 A, USB, single cell", tags:"tp4056 charger lithium usb", info:"Charges one lithium cell from a USB socket.", with:["cell","buck"]},
  {id:"buck", cat:"power", name:"LM2596 step-down module", price:240, spec:"4 to 40 V in, adjustable out", tags:"lm2596 buck converter step down regulator dc", info:"Turns a higher battery voltage into the voltage you need. Set the output with a meter before connecting.", with:["meter","cell","mg996r"]},

  {id:"relay", cat:"modules", name:"2-channel relay module", price:360, spec:"5 V coil, screw terminals", tags:"relay module 2 channel 5v", info:"Switches a separate circuit from a board pin. Leave mains wiring to a qualified electrician.", with:["esp8266","jumpers"]},
  {id:"oled", cat:"modules", name:"0.96 inch OLED display", price:680, spec:"128 × 64, I2C", tags:"oled display 0.96 ssd1306 128x64 screen", info:"A small sharp screen that needs only two signal wires.", with:["esp32","nano","breadboard"]},
  {id:"lcd", cat:"modules", name:"16 × 2 LCD with I2C", price:720, spec:"Blue backlight, 5 V", tags:"lcd 1602 16x2 16 x 2 i2c display screen", info:"Two lines of 16 characters. The I2C board on the back cuts the wiring to four wires.", with:["uno","jumpers"]},
  {id:"pump", cat:"motors", name:"Mini water pump", price:230, spec:"Submersible, 3 to 6 V", tags:"water pump mini submersible", info:"Sits under water and pushes it through a thin tube. Do not run it dry.", with:["relay","soil"]},

  {id:"breadboard", cat:"tools", name:"Breadboard, 830 points", price:350, spec:"Full size, 2 power rails per side", tags:"breadboard bread board 830 solderless", info:"Build and change a circuit without solder.", with:["jumpers","resistors","nano"]},
  {id:"jumpers", cat:"cables", name:"Jumper wires, 40 pieces", pack:true, price:260, spec:"20 cm, male to female", tags:"jumper wire wires dupont male female cable", info:"A ribbon of 40 wires. Peel off as many as you need.", with:["breadboard","uno"]},
  {id:"resistors", cat:"semis", name:"Resistor kit, 600 pieces", pack:true, price:890, spec:"30 values, 1/4 W, 1 %", tags:"resistor resistors kit assorted set", info:"Thirty common values, twenty of each. The colour bands show the value.", with:["breadboard","meter"]},
  {id:"iron", cat:"tools", name:"Soldering iron, 60 W", price:1850, spec:"Adjustable temperature, 230 V", tags:"soldering iron solder 60w", info:"Adjustable from 200 to 450 °C, with a replaceable tip.", with:["meter","resistors"]},
  {id:"meter", cat:"tools", name:"Digital multimeter", price:2450, spec:"Volts, amps, ohms, continuity", tags:"multimeter meter digital tester", info:"Finds the loose wire, the flat battery and the wrong resistor.", with:["iron","resistors"]},

  {id:"esp32s3", cat:"micro", name:"ESP32-S3 dev board", full:"ESP32-S3 DevKitC-1 Dev Board N16R8 WiFi Bluetooth IoT", price:1530, spec:"Wi-Fi, Bluetooth LE, 2 USB-C, 3.3 V", tags:"esp32 s3 esp32s3 devkitc wroom wifi bluetooth", info:"Dual-core board with native USB, so it can act as a keyboard, camera host or serial device. Its pins are 3.3 V.", with:["breadboard","jumpers","oled"]},
  {id:"a4988", cat:"drivers", name:"A4988 stepper driver", price:290, spec:"1 stepper motor, up to 1/16 step", tags:"a4988 stepper driver cnc 3d printer", info:"Drives one stepper motor. Set the current limit with the small trimmer before you connect the motor.", with:["nema17","buck","jumpers"]},
  {id:"lm8uu", cat:"cnc", name:"LM8UU linear bearing", price:180, spec:"8 mm shaft, 15 × 24 mm", tags:"lm8uu linear bearing 8mm cnc 3d printer", info:"Slides along an 8 mm smooth rod in 3D printers and small CNC machines.", with:["leadscrew","coupler","nema17"]},
  {id:"coupler", cat:"cnc", name:"Flexible shaft coupler, 5 to 8 mm", price:220, spec:"Joins a NEMA 17 to an 8 mm screw", tags:"flexible shaft coupler coupling 5mm 8mm cnc", info:"Connects the 5 mm motor shaft to an 8 mm lead screw and takes up small alignment errors.", with:["nema17","leadscrew","lm8uu"]},
  {id:"leadscrew", cat:"cnc", name:"T8 lead screw with brass nut", price:950, spec:"8 mm, 8 mm lead", tags:"t8 lead screw leadscrew brass nut 8mm cnc z axis", info:"Turns the rotation of a stepper into straight movement.", with:["coupler","nema17","lm8uu"]},
  {id:"batt9v", cat:"batteries", name:"9 V battery", price:350, spec:"Alkaline, 6LR61", tags:"9v 9 v battery alkaline 6lr61 pp3", info:"For meters and small low-current circuits. It is a poor choice for motors.", with:["meter","buck"]},
  {id:"header", cat:"cables", name:"Pin header strip, male", price:30, spec:"2.54 mm pitch, break to length", tags:"pin header strip male 40 pin 2.54mm connector berg", info:"Snap off as many pins as you need and solder them to a board.", with:["iron","jumpers","esp32"]},
  {id:"terminal", cat:"cables", name:"Screw terminal block", price:25, spec:"5 mm pitch, PCB mount", tags:"screw terminal block connector 2 pin 3 pin pcb kf301", info:"Connect bare wires to a board with a screwdriver.", with:["iron","relay"]},
  {id:"led", cat:"semis", name:"LED 5 mm, red", price:5, spec:"2 V, 20 mA", tags:"led 5mm red light diode", info:"Always use a series resistor. 220 ohm suits a 5 V supply.", with:["res1","breadboard"]},
  {id:"res1", cat:"semis", name:"Resistor 10 kΩ, 1/4 W", price:2, spec:"Through hole, 5 %", tags:"resistor 10k ohm 1/4w quarter watt", info:"Sold one by one. The usual value for pull-up and pull-down.", with:["led","breadboard","tact"]},
  {id:"ecap", cat:"semis", name:"Electrolytic capacitor 1000 µF", price:30, spec:"25 V, radial", tags:"capacitor electrolytic 1000uf 25v radial", info:"Smooths a supply. The stripe marks the negative leg.", with:["to220","diode"]},
  {id:"cer", cat:"semis", name:"Ceramic capacitor 100 nF", price:5, spec:"50 V, code 104", tags:"capacitor ceramic 100nf 0.1uf 104 disc", info:"Put one beside every chip, close to its power pins.", with:["dip","dip28"]},
  {id:"to92", cat:"semis", name:"BC547 transistor", price:10, spec:"NPN, 45 V, 100 mA", tags:"bc547 transistor npn to92", info:"A small NPN transistor for switching and amplifying.", with:["res1","led"]},
  {id:"to220", cat:"semis power", name:"L7805 voltage regulator", price:60, spec:"5 V out, up to 1.5 A", tags:"l7805 7805 lm7805 voltage regulator 5v to220", info:"Gives a steady 5 V from a 7 V or higher supply. Add a heat sink for larger loads.", with:["ecap","cer","diode"]},
  {id:"diode", cat:"semis", name:"1N4007 diode", price:5, spec:"1000 V, 1 A", tags:"1n4007 diode rectifier", info:"The common rectifier diode. The white band marks the cathode.", with:["ecap","relay"]},
  {id:"dip", cat:"semis", name:"NE555 timer", price:45, spec:"DIP-8, 4.5 to 16 V", tags:"ne555 555 timer ic chip", info:"Makes delays, pulses and flashing lights without any code.", with:["res1","cer","led"]},
  {id:"dip28", cat:"semis micro", name:"ATmega328P chip", price:890, spec:"DIP-28, 5 V", tags:"atmega328p atmega328 atmega chip ic microcontroller", info:"The chip from the Uno, for building your own board.", with:["cer","breadboard"]},
  {id:"pot", cat:"modules", name:"Potentiometer 10 kΩ", price:60, spec:"Linear, single turn", tags:"potentiometer pot 10k variable resistor knob", info:"A knob for volume, brightness or speed.", with:["nano","breadboard"]},
  {id:"tact", cat:"modules", name:"Push button, 6 mm", price:10, spec:"4 pin, momentary", tags:"push button tactile switch 6mm tact", info:"A small button that connects while you press it.", with:["res1","breadboard"]},
  {id:"buzzer", cat:"modules", name:"Active buzzer, 5 V", price:70, spec:"About 2.5 kHz", tags:"buzzer active 5v beeper", info:"Beeps as soon as it gets 5 V. No tone code needed.", with:["to92","nano"]},
  {id:"seg7", cat:"modules", name:"7-segment display, 1 digit", price:60, spec:"Red, common cathode", tags:"7 segment display seven digit red", info:"Shows one number. Use a resistor on each segment.", with:["res1","nano"]}
];

/* Texts behind the footer links. DRAFTS: read them and change them to your real rules before the shop opens. */
const POLICIES = {
  privacy: ["Privacy Policy", ["Without an account, your cart and favourites are saved only in your own browser.", "With an account, we keep your name, email, phone, address, cart and favourites on our own server. Your password is stored only in a scrambled form that we cannot read.", "You can delete your account at any time on the My Account page. Safety copies are removed after 14 days.", "An item list or Excel sheet that you add is read on your device. It is not uploaded to us.", "We see your order only when you send it to us. We use it to prepare and deliver that order."]],
  returns: ["Return Policy", ["You can return a product within 5 days.", "You get your money back or a replacement.", "Contact us before you send a product back."]],
  terms: ["Terms and Conditions", ["Prices are in Sri Lankan rupees.", "We confirm the stock, the total and the delivery cost before you pay.", "Items marked as a request are not part of the order until we confirm the price."]]
};
