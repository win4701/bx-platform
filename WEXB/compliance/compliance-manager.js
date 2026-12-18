'use strict';
const { checkKyc }=require('./kyc'); const { checkAml }=require('./aml'); const { checkSanctions }=require('./sanctions');
class ComplianceManager {
  constructor(services={}) { this.services=services; }
  async check(payment, context={}) {
    const results=[];
    for (const [name,fn] of [['KYC',checkKyc],['AML',checkAml],['SANCTIONS',checkSanctions]]) {
      const service=this.services[name];
      const result = service ? await service(payment, context) : await fn(payment, context);
      results.push({name,...result});
    }
    const failed=results.find(x=>!x.approved);
    return {approved:!failed,reason:failed?`${failed.name}: ${failed.reason}`:null,checks:results};
  }
}
module.exports={ComplianceManager};
