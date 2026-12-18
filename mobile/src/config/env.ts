import Constants from 'expo-constants';
const extra=Constants.expoConfig?.extra as {apiUrl?:string;wsUrl?:string}|undefined;
const apiUrl=process.env.EXPO_PUBLIC_API_URL??extra?.apiUrl;
if(!apiUrl) throw new Error('EXPO_PUBLIC_API_URL must point to the deployed Bloxio API');
export const env=Object.freeze({apiUrl:apiUrl.replace(/\/$/,''),wsUrl:process.env.EXPO_PUBLIC_WS_URL??extra?.wsUrl??apiUrl.replace(/^http/,'ws'),requestTimeoutMs:15000});
