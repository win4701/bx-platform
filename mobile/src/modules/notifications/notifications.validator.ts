import { notificationIdSchema } from './notifications.schema'; export const notificationsValidator={validId(value:unknown):boolean{return notificationIdSchema.safeParse(value).success;}};
