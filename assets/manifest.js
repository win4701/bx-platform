const BXS_NETWORK_ASSETS = Object.freeze({
  base: '/assets',
  theme: Object.freeze({
    dark: '#03464F',
    light: '#E6F4F6',
    muted: '#9CC8CE'
  }),
  icons: Object.freeze({
    logo: '/assets/icons/logo.svg',
    dashboard: '/assets/icons/dashboard.svg',
    users: '/assets/icons/users.svg',
    wallets: '/assets/icons/wallets.svg',
    assets: '/assets/icons/assets.svg',
    deposits: '/assets/icons/deposits.svg',
    withdrawals: '/assets/icons/withdrawals.svg',
    transfers: '/assets/icons/transfers.svg',
    treasury: '/assets/icons/treasury.svg',
    validators: '/assets/icons/validators.svg',
    bridge: '/assets/icons/bridge.svg',
    governance: '/assets/icons/governance.svg',
    monitoring: '/assets/icons/monitoring.svg',
    audit: '/assets/icons/audit.svg',
    emergency: '/assets/icons/emergency.svg',
    settings: '/assets/icons/settings.svg',
    search: '/assets/icons/search.svg',
    notifications: '/assets/icons/notifications.svg',
    menu: '/assets/icons/menu.svg',
    close: '/assets/icons/close.svg',
    chevronDown: '/assets/icons/chevron-down.svg',
    chevronLeft: '/assets/icons/chevron-left.svg',
    chevronRight: '/assets/icons/chevron-right.svg',
    check: '/assets/icons/check.svg',
    warning: '/assets/icons/warning.svg',
    error: '/assets/icons/error.svg',
    info: '/assets/icons/info.svg'
  }),
  images: Object.freeze({
    logo: '/assets/images/logo.png',
    logoLight: '/assets/images/logo-light.png',
    logoDark: '/assets/images/logo-dark.png',
    favicon: '/assets/images/favicon.png',
    defaultAvatar: '/assets/images/default-avatar.png',
    emptyState: '/assets/images/empty-state.svg',
    errorState: '/assets/images/error-state.svg',
    background: Object.freeze({
      loginBg: '/assets/images/background/login-bg.jpg',
      dashboardBg: '/assets/images/background/dashboard-bg.jpg'
    })
  }),
  fonts: Object.freeze({
    inter: Object.freeze({
      regular: '/assets/fonts/inter/Inter-Regular.woff2',
      medium: '/assets/fonts/inter/Inter-Medium.woff2',
      semiBold: '/assets/fonts/inter/Inter-SemiBold.woff2',
      bold: '/assets/fonts/inter/Inter-Bold.woff2'
    })
  })
});

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BXS_NETWORK_ASSETS };
}
