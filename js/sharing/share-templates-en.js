/*
 * English versions of the built-in email (MiCRM) and WhatsApp templates, used
 * when the proposal has "Mandar em inglês" ticked. Same placeholders and
 * conditional lines as share-templates.js. Templates created by the user have
 * no English version and keep their own text.
 */

(function (root) {
    "use strict";

    const VIDEO_HOW = "https://www.youtube.com/watch?v=9cBMEpVAxuQ";

    const FLEET_EXTRA_BULLETS = `{?driverid}* Driver identification through Driver ID;
{?imobilizacao}* Remote immobilisation of the vehicle in case of theft;
{?inibicao}* Engine start inhibition without driver identification;
{?horas}* Working-hours control through the hour-meter connection;
{?bateria}* Battery theft or low-voltage alerts, 24 hours a day;`;

    const LINKS = `* How Cartrack works: ${VIDEO_HOW}
* Cartrack security: https://www.youtube.com/watch?v=8xw6B06AXZw
* Customer cases and testimonials: https://blog.cartrack.pt/`;

    const FLEET_BULLETS = `* GPS location and trip history;
* Control of mileage, speeds and ignition status;
* Geofences and security alerts;
{?can}* Fuel and cost control through CANBus integration;
${FLEET_EXTRA_BULLETS}
* Detailed fleet activity reports.`;

    const EN = {
        tacografos: {
            subject: "Cartrack Commercial Proposal – Fleet Management, Security and Remote Tachograph Download",
            email: `Dear {Sr} {cursor},
As discussed, please find attached Cartrack's commercial proposal, with the solution presented for the location, security and management of your fleet, including the remote tachograph download service.
Through our web platform and mobile app, you can track and manage your vehicles in real time, with features such as:

${FLEET_BULLETS}

*Remote Tachograph Download Service*
Cartrack also offers a solution that automates the remote download of tachograph and driver card data, with no need to bring the vehicles to your premises or rely on manual processes.
This service allows you to:

* Download tachograph and driver card data remotely;
* Make it easier to meet the legal obligations on download periods and data archiving;
* Reduce administrative tasks and unnecessary trips;
* Centralise and simplify the management of fleet information.

This way you can save time, reduce operating costs and keep tighter control over the information on your vehicles and drivers.

In addition, we provide free installation by certified technicians, at the place and time that suit your company best, as well as training and permanent support.
To get to know our solutions better, here is some content you may want to look at:

${LINKS}

I would like to hear your opinion on the proposal and understand whether the solution presented meets your company's needs.
I am fully available to answer any questions or to schedule a short presentation of the platform, where I can demonstrate the different features.
Thank you in advance for your attention. I hope to have the opportunity to work with you and your team.
Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
As discussed, I am sending the PDF proposal for the management of your fleet, with *remote tachograph download*.
On our platform you track your vehicles in real time and download tachograph and driver card data remotely, with no trips and within the legal deadlines.
{?extras_frota}The proposal also includes {frota_extras}.
*Installation is free*, by certified technicians, with training and support included.
How it works: ${VIDEO_HOW}
I am available for any questions or a short demo.
{assinatura}`
        },

        empresas: {
            subject: "Cartrack Commercial Proposal – Fleet Management and Security",
            email: `Dear {Sr} {cursor},
As discussed, please find attached Cartrack's commercial proposal, with the solution presented for the location, security and management of your fleet.
Through our web platform and mobile app, you can track and manage your vehicles in real time, with features such as:

${FLEET_BULLETS}

One of our main differentiators is security: Cartrack has a 98% recovery rate for stolen vehicles, with a permanent control room available 24 hours a day, 365 days a year, to monitor and respond to theft or emergency situations.

In addition, we provide free installation by certified technicians, at the place and time that suit your company best, as well as training and permanent support.
To get to know our solutions better, here is some content you may want to look at:

${LINKS}

I would like to hear your opinion on the proposal and understand whether the solution presented meets your company's needs.

I am fully available to answer any questions or to schedule a short presentation of the platform.
Thank you in advance for your attention. I hope to have the opportunity to work with you and your team.

Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
As discussed, I am sending the PDF proposal for the management and security of your fleet.
{?can}Real-time location, mileage and fuel control, alerts and reports, on the web platform and in the app.
{?!can}Real-time location, mileage and speed control, alerts and reports, on the web platform and in the app.
{?extras_frota}The proposal also includes {frota_extras}.
We have a *98% recovery rate* for stolen vehicles, with a 24/7/365 control room, and *installation is free*.
How it works: ${VIDEO_HOW}
I am available to answer questions or schedule a short demo.
{assinatura}`
        },

        trackfuel: {
            subject: "Cartrack Commercial Proposal – TrackFuel: Fuel Security and Control",
            email: `Dear {Sr} {cursor},

As discussed, please find attached Cartrack's commercial proposal for the TrackFuel solution, designed to strengthen the security and control of your vehicles' fuel, helping to prevent theft and fuel losses.

With this solution, integrated with our fleet management and location platform, you can benefit from features such as:

* Fuel cap monitoring: alerts whenever the fuel cap is opened;
* Fuel control: detection and alerts when fuel is gained or lost;
* Temporary deactivation button: lets you pause alerts during authorised operations, such as refuelling or maintenance;
{?sirene}* Security siren: sounds an alarm when the fuel cap is opened in a potential fuel theft situation.

The solution also lets you follow the events on the Cartrack platform, giving you greater visibility of your operations and helping to identify suspicious situations, reduce losses and protect your company's assets.

One of our main differentiators is permanent monitoring: we have a control room available 24 hours a day, 365 days a year, to monitor alerts and support you in theft or emergency situations.

In addition, we provide free installation by certified technicians, at the place and time that suit your company best, as well as training and permanent support.
I would like to hear your opinion on the proposal and understand whether the solution presented meets your company's needs.

I am fully available to answer any questions or to schedule a short presentation of the solution.
Thank you in advance for your attention. I hope to have the opportunity to work with you and your team.

Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
As discussed, I am sending the PDF proposal for the *TrackFuel* solution, for the security and control of your vehicles' fuel.
You get alerts when the fuel cap is opened and when fuel is gained or lost, with a button to deactivate alerts during authorised refuelling.
{?sirene}It also includes a security siren, which sounds if the cap is opened in a potential theft situation.
Everything is followed on the Cartrack platform and by our 24/7/365 control room. *Installation is free*, with training and support included.
I am available for any questions or a short presentation.
{assinatura}`
        },

        carro: {
            subject: "Cartrack Proposal – Vehicle Security and Management Solutions",
            email: `Dear {Sr} {cursor},

As discussed, please find attached the detailed proposal for your vehicle.
Cartrack offers 3 solutions, distinguished by the features included:

*QUICK BASE*

* Real-time GPS location through the App;
* Vehicle recovery in case of theft, with support from the authorities;
* 24/7/365 control room;
* Platform with trip history, speeds, odometer, alerts, geofences and reports.

Investment:
• 36 months: installation €0 + €8.50/month
• 12 months: installation €79.90 + €6.00/month

*QUICK SILVER*
Includes all the Base features, plus:

* Panic button;
* CARWATCH, with temporary vehicle protection and a phone call in case of movement, displacement or ignition.

Investment:
• 36 months: installation €0 + €10.50/month
• 12 months: installation €79.90 + €8.00/month

*QUICK GOLD*
Includes all the Silver features, plus:

* Remote immobilisation of the vehicle in confirmed theft or emergency situations.

Investment:
• 36 months: installation €0 + €12.50/month
• 12 months: installation €109.90 + €9.00/month

VAT at the legal rate in force is added to the prices shown.

Installation is carried out by certified technicians, usually in 1 to 2 hours, in a discreet area of the vehicle. The device has a lifetime warranty and, if you change vehicle, it can be transferred to the new one.

Monthly payment is made by direct debit on the first working day of each month.

To get to know the solution better, here are some presentation videos:

* How Cartrack works: ${VIDEO_HOW}
* Cartrack security: https://www.youtube.com/watch?v=8xw6B06AXZw
* Platform demonstration: https://www.youtube.com/watch?v=wX2RJv-6zJM

I am of course available to answer any questions and to help you choose the most suitable solution for your vehicle.

Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
As discussed, I am sending the PDF proposal for your vehicle. In short (+ VAT):
*Quick Base* – 36 months: €0 + €8.50/month | 12 months: €79.90 + €6.00/month
*Quick Silver* (+ panic button and Carwatch) – €0 + €10.50/month | €79.90 + €8.00/month
*Quick Gold* (+ remote immobilisation) – €0 + €12.50/month | €109.90 + €9.00/month
Installation by certified technicians and a lifetime warranty on the device.
How it works: ${VIDEO_HOW}
Any questions, I am here to help!
{assinatura}`
        },

        moto: {
            subject: "Cartrack Proposal – Motorcycle Security and Location",
            email: `Dear {Sr} {cursor},

Following our call, please find attached the detailed proposal for your motorcycle.
The Asset Tracker Lite solution was designed specifically for motorcycles and includes:

* Real-time GPS location through the App;
* Motorcycle recovery in case of theft, sharing the location with the authorities;
* 24/7/365 permanent support room;
* Platform with trip history, speeds, alerts, geofences, reports and battery level;
* Ignition, movement-without-ignition, fall and low-battery alerts;
* Direct contact from the permanent support service with the owner or emergency contacts in case of an alert.

Investment

* 36 months: installation €80 + €8/month
* 24 months: installation €80 + €11/month
* 12 months: installation €80 + €13/month
* New option: installation €0 + €11/month, with a 36-month commitment

When you add more vehicles to the same contract, you get a €1 monthly discount per vehicle, up to a maximum of 3 vehicles.
VAT at the legal rate in force is added to the prices shown.
Installation is simple, connecting just two cables, with the device placed in a discreet area of the motorcycle. There are two connection options — to the ignition or to the battery — depending on how the vehicle is used. The device has a lifetime warranty.
Installation is scheduled according to your availability and, once the contract is formalised, can usually be done within 2 to 3 days.
To get to know the solution better, here are some presentation videos:

* How Cartrack works: ${VIDEO_HOW}
* Cartrack security: https://www.youtube.com/watch?v=8xw6B06AXZw

I am of course available to answer any questions and to help you choose the most suitable option.
Cartrack would be delighted to have you as a customer.
Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Following our call, I am sending the PDF proposal for your motorcycle (*Asset Tracker Lite*).
It includes GPS location in the App, recovery in case of theft, 24/7 support and ignition, movement, fall and battery alerts.
*Investment (+ VAT):* 36 months: €80 + €8/month | 24 months: €80 + €11/month | 12 months: €80 + €13/month
Or *€0 installation* + €11/month, with a 36-month commitment.
How it works: ${VIDEO_HOW}
We would be delighted to have you as a customer!
{assinatura}`
        },

        vision: {
            subject: "Commercial Proposal | Cartrack Vision Solution",
            email: `{saudacao}, {Sr} {cursor},

I hope you are well.

{?uma_vision}Following our conversation, we are pleased to present our commercial proposal for the Cartrack {vision_nomes} solution, integrated with the fleet management and location platform.
{?!uma_vision}Following our conversation, we are pleased to present our commercial proposal for the Cartrack Vision solution, integrated with the fleet management and location platform.

{?dualai}This solution combines video surveillance, telematics and Artificial Intelligence, giving a more complete view of the operation and automatically identifying risk situations such as fatigue, distraction, phone use while driving, seat belt not worn, collision risk and unintentional lane departure.
{?!dualai}This solution combines video surveillance and telematics, giving a more complete view of the operation, with video recording and real-time tracking of the vehicles.

{?varias_vision}Attached is our proposal, where you can see the {vision_qtd} solution options presented, with their features and commercial conditions:
{?!varias_vision}Attached is our proposal, where you can see the features and commercial conditions of the solution:

{?road}*Road Vision* – Exterior video surveillance, with video capture, live streaming and image capture.
{?dual}*Dual Vision* – Exterior and cabin video surveillance, with video capture, live streaming and real-time tracking.
{?dualai}*Dual Vision AI* – Our most complete solution, with Artificial Intelligence applied to exterior and cabin monitoring, coaching features and night vision.
{?extras_vision}As an add-on, the proposal also includes {vision_extras}.
{?varias_vision}{?dualai}We would like to highlight Dual Vision AI, as it offers the greatest capacity for prevention and monitoring, strengthening the safety of drivers and vehicles, reducing risky behaviour and making it easier to analyse incidents, by integrating video, location, fleet management and Artificial Intelligence.
{?varias_vision}The proposal sets out the installation conditions, monthly fees and commitment periods of each option, with the prices shown plus VAT at the legal rate in force.
{?!varias_vision}The proposal sets out the installation conditions, monthly fee and commitment period, with the prices shown plus VAT at the legal rate in force.

{?varias_vision}We are fully available to answer any questions or provide additional information. If you think it appropriate, we would be happy to schedule a meeting or demonstration to present the features of the solution and understand which option best suits the needs of your operation.
{?!varias_vision}We are fully available to answer any questions or provide additional information. If you think it appropriate, we would be happy to schedule a meeting or demonstration to present the features of the solution.

Thank you in advance for your attention. We look forward to your feedback.

Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
{?uma_vision}Following our conversation, I am sending the PDF proposal for the *Cartrack {vision_nomes}* solution, integrated with Cartrack location.
{?varias_vision}Following our conversation, I am sending the PDF proposal for the *Cartrack Vision* solution, with the options {vision_nomes}.
{?!uma_vision}{?!varias_vision}Following our conversation, I am sending the PDF proposal for the *Cartrack Vision* solution.
{?road}*Road Vision*: exterior camera, with live video and image capture.
{?dual}*Dual Vision*: exterior and cabin cameras, with live video.
{?dualai}*Dual Vision AI*: exterior and cabin with Artificial Intelligence, which detects fatigue, distraction, phone use and collision risk.
{?extras_vision}It also includes {vision_extras}.
VAT is added to the proposal prices.
We would be happy to schedule a demo. I look forward to your feedback!
{assinatura}`
        },

        "vision-tvde": {
            subject: "Cartrack {vision_nomes} Proposal – Security for TVDE",
            email: `{saudacao}, {Sr} {cursor},

I hope you are well.

Following our conversation, we are pleased to present our proposal for the *Cartrack {vision_nomes}* solution, especially suited to the *_TVDE_* (ride-hailing) sector, where the safety of drivers, passengers and vehicles is fundamental.

Integrated with the Cartrack fleet management and location platform, this solution strengthens the security of the operation, helps follow incidents and provides video records that can be useful when analysing incidents.

{?habitaculo}The solution lets you see what happens outside and inside the vehicle, contributing to greater protection for drivers and passengers, as well as a better analysis of any incidents.
{?!habitaculo}The solution lets you see what happens outside the vehicle, contributing to greater protection for drivers and passengers, as well as a better analysis of any incidents.
{?dualai}With Artificial Intelligence, it also automatically detects risk situations such as fatigue, distraction or phone use while driving.

We are fully available to answer any questions. Thank you for your attention; we look forward to your feedback.

Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Following our conversation, I am sending the PDF proposal for the *Cartrack {vision_nomes}* solution, designed for _TVDE_.
{?habitaculo}Camera outside and inside the vehicle, integrated with Cartrack location: more safety for driver and passengers and video records to analyse any incident.
{?!habitaculo}Camera outside the vehicle, integrated with Cartrack location: more safety and video records to analyse any incident.
{?dualai}With Artificial Intelligence, it detects fatigue, distraction and phone use.
I am available for any questions. I look forward to your feedback!
{assinatura}`
        },

        "docs-empresa": {
            subject: "Cartrack – Documents needed for the contract",
            email: `{saudacao}, {Sr} {cursor},
I hope this email finds you well.
So that we can draw up the contract, we need you to send the following documents:

* Identification document of the management;
* Vehicle documents or a list (Plate; Make; Model; Year and Colour);
* Proof of IBAN where the company name is visible;
* Permanent certificate code;
* Email address for alerts and invoicing, as well as emergency contacts;

If you have any questions, please do not hesitate to contact me.
Cartrack would be delighted to have you as customers,

Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
So that we can draw up the contract, I need the following documents:
• Identification of the management
• Vehicle documents (or a list: plate, make, model, year and colour)
• Proof of IBAN with the company name, and the permanent certificate code
• Email for alerts/invoicing and emergency contacts
You can send them here or by email. Thank you!
{assinatura}`
        },

        "docs-particular": {
            subject: "Cartrack – Documents for the contract process",
            email: `{saudacao}, {Sr} {cursor},

I hope you are well,

To start the contract process, the following documents are required,

* Identification document of the vehicle owner;
* Vehicle document;
* Proof of IBAN where the account holder is visible;
* 2 emergency contacts with their names;

Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
To start the contract, I need:
• Identification document of the owner
• Vehicle document
• Proof of IBAN showing the account holder
• 2 emergency contacts (name and number)
You can send them here. Thank you!
{assinatura}`
        },

        "envio-contrato": {
            subject: "Cartrack Contract – for signature",
            email: `{saudacao}, {Sr} {cursor},

Please find the contract attached. Please sign as close as possible to the signature on your identification document in the places marked with an X, initial the remaining pages and return all the pages of the contract, duly signed and initialled. Once the signed contract is sent, I will contact you to schedule the installation.

Note: the first page needs 2 signatures.

Kind regards,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
I am sending the Cartrack contract in PDF for signature.
Please sign in the places marked with an *X* (as close as possible to the signature on your identification document) and initial the remaining pages. *The 1st page needs 2 signatures.*
Then return all the pages to me and I will contact you to schedule the installation.
Thank you!
{assinatura}`
        },

        prospecao: {
            subject: "More control and security for your fleet",
            email: `Managing a fleet means constant challenges: controlling fuel costs, ensuring efficient use of vehicles and preventing theft or misuse.

My name is {nome} and I represent Cartrack, a company specialised in fleet management and security.

Through our management platform and mobile app, we help companies to:

* Track vehicles in real time and review the trips made;
* Control mileage, consumption and driving behaviour;
* Receive security alerts and detect misuse;
* Recover stolen vehicles, with 24/7/365 support and a recovery rate of over 90%.

In addition, installation is free, carried out by certified technicians and adapted to your company's availability, without affecting the vehicles' warranty.

Would it make sense to schedule a short 15-minute conversation to see whether we can add value to the management of your fleet?

I would be happy to present the solution and understand the needs of your operation.

Kind regards,`,
            whatsapp: `{saudacao}!
My name is {nome} and I represent Cartrack, specialists in fleet management and security.
We help companies control fuel, mileage and vehicle use, with real-time location and recovery in case of theft (24h support).
*Installation is free* and adapted to your availability.
Would it make sense to talk for 15 minutes to see whether we can help with the management of your fleet?
{assinatura}`
        }
    };

    root.CTShareTemplatesEn = Object.freeze(EN);

})(globalThis);
