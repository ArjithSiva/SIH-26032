import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const openNotifications = useCallback(() => {
    setNotificationsOpen(true);
  }, []);

  const closeNotifications = useCallback(() => {
    setNotificationsOpen(false);
  }, []);

  const toggleNotifications = useCallback(() => {
    setNotificationsOpen((v) => !v);
  }, []);

  const value = useMemo(
    () => ({
      notificationsOpen,
      setNotificationsOpen,
      openNotifications,
      closeNotifications,
      toggleNotifications,
    }),
    [notificationsOpen, openNotifications, closeNotifications, toggleNotifications]
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) {
    return {
      notificationsOpen: false,
      setNotificationsOpen: () => {},
      openNotifications: () => {},
      closeNotifications: () => {},
      toggleNotifications: () => {},
    };
  }
  return ctx;
}
