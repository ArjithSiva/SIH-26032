import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const openNotifications = useCallback(() => {
    setMobileDrawerOpen(false);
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
      mobileDrawerOpen,
      setMobileDrawerOpen,
      notificationsOpen,
      setNotificationsOpen,
      openNotifications,
      closeNotifications,
      toggleNotifications,
    }),
    [mobileDrawerOpen, notificationsOpen, openNotifications, closeNotifications, toggleNotifications]
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) {
    return {
      mobileDrawerOpen: false,
      setMobileDrawerOpen: () => {},
      notificationsOpen: false,
      setNotificationsOpen: () => {},
      openNotifications: () => {},
      closeNotifications: () => {},
      toggleNotifications: () => {},
    };
  }
  return ctx;
}
