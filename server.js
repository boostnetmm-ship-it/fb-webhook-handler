const express = require('express');
const bodyParser = require('body-parser');
const admin = require('firebase-admin');

const app = express();
app.use(bodyParser.json());

// --- ၁။ Firebase Admin SDK ကို Initialize လုပ်ခြင်း ---
// Render ရဲ့ Environment Variables ထဲက Key တွေကို သုံးထားပါတယ်
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // Private Key ထဲက \n တွေကို စနစ်တကျ ပြန်ပြင်ပေးခြင်း
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    })
  });
}

const db = admin.firestore();

// --- ၂။ Facebook Webhook Verification (GET Request) ---
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode && token) {
    if (mode === 'subscribe' && token === process.env.FB_VERIFY_TOKEN) {
      console.log('WEBHOOK_VERIFIED');
      res.status(200).send(challenge);
    } else {
      res.sendStatus(403);
    }
  }
});

// --- ၃။ Facebook Message လက်ခံခြင်း (POST Request) ---
app.post('/webhook', async (req, res) => {
  const body = req.body;

  if (body.object === 'page') {
    body.entry.forEach(async (entry) => {
      // Message event ကို ယူခြင်း
      const webhook_event = entry.messaging[0];
      
      if (webhook_event.message && webhook_event.message.text) {
        const senderId = webhook_event.sender.id;
        const messageText = webhook_event.message.text;

        console.log(`Received message from ${senderId}: ${messageText}`);

        // Firestore ထဲမှာ Data သိမ်းခြင်း
        try {
          await db.collection('messages').add({
            senderId: senderId,
            text: messageText,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            pageId: entry.id,
            status: 'unread'
          });
        } catch (error) {
          console.error('Error saving to Firestore:', error);
        }
      }
    });

    // Facebook ဆီကို Message ရရှိကြောင်း ပြန်ကြားပေးခြင်း
    res.status(200).send('EVENT_RECEIVED');
  } else {
    res.sendStatus(404);
  }
});

// Server ကို စတင်နှိုးခြင်း
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
