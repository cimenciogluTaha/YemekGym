import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

export function useNotifications() {
  const [permission, setPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    if (!('Notification' in window)) {
      console.log('Bu tarayıcı bildirimleri desteklemiyor.');
      return;
    }
    setPermission(Notification.permission);
  }, []);

  const requestPermission = async () => {
    if (!('Notification' in window)) return;

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        toast.success('Bildirim izni onaylandı! Artık hatırlatmalar alacaksınız.');
        sendNotification('Harika! 🎉', 'Akıllı bildirimler başarıyla aktifleştirildi.');
      } else {
        toast.error('Bildirim izni reddedildi.');
      }
    } catch (error) {
      console.error('Bildirim izni istenirken hata oluştu:', error);
    }
  };

  const sendNotification = (title: string, body: string, icon: string = '/logo-192.png') => {
    if (!('Notification' in window)) return;

    if (Notification.permission === 'granted') {
      try {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready.then((registration) => {
            registration.showNotification(title, {
              body,
              icon,
              badge: '/logo-192.png',
              vibrate: [200, 100, 200]
            } as NotificationOptions & { vibrate?: number[] });
          });
        } else {
          new Notification(title, { body, icon });
        }
      } catch (error) {
        console.error('Bildirim gönderme hatası:', error);
        // Fallback to toast
        toast(title + ' - ' + body);
      }
    } else {
      // Fallback to toast if no permission
      toast(title + ' - ' + body);
    }
  };

  return { permission, requestPermission, sendNotification };
}
