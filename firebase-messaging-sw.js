/* Firebase Cloud Messaging background worker for the Indra Mart Admin PWA. */
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
firebase.initializeApp({
  apiKey: "AIzaSyDYReEm0iwI391FqIjZ2dn2ngacQwAoB9w",
  authDomain: "indra-mart-fbe96.firebaseapp.com",
  projectId: "indra-mart-fbe96",
  storageBucket: "indra-mart-fbe96.firebasestorage.app",
  messagingSenderId: "486603910169",
  appId: "1:486603910169:web:260d8589f9c9578ead0e88",
  measurementId: "G-9QNBG4BS4C"
});
const messaging = firebase.messaging();
messaging.onBackgroundMessage(payload => {
  const title = payload?.notification?.title || "Indra Mart - New Order";
  const options = {
    body: payload?.notification?.body || "आपके store पर नई order आई है।",
    data: { url: "./" },
    tag: payload?.data?.order_id || "indra-new-order",
    renotify: true
  };
  self.registration.showNotification(title, options);
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) if ("focus" in client) return client.focus();
    if (clients.openWindow) return clients.openWindow("./");
  }));
});
