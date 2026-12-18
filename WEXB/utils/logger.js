'use strict';
class Logger {
  constructor(sink=console) { this.sink=sink; }
  info(message,meta={}) { this.sink.info?.('[WEXB]',message,meta); }
  warn(message,meta={}) { this.sink.warn?.('[WEXB]',message,meta); }
  error(message,meta={}) { this.sink.error?.('[WEXB]',message,meta); }
}
module.exports={Logger};
