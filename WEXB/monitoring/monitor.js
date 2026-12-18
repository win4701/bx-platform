'use strict';
const { Metrics }=require('./metrics'); const { Alerts }=require('./alerts');
class Monitor {
  constructor({events}={}) { this.metrics=new Metrics(); this.alerts=new Alerts(); events?.on('payment.created',()=>this.metrics.increment('payments.created')); events?.on('payment.status',e=>this.metrics.increment(`payments.${String(e.status).toLowerCase()}`)); }
  health() { return {metrics:this.metrics.snapshot(),alerts:this.alerts.list()}; }
}
module.exports={Monitor};
