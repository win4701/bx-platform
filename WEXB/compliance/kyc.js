'use strict';
async function checkKyc(payment, context={}) { void payment; return context.kycVerified===true?{approved:true}:{approved:false,reason:'KYC verification evidence not supplied'}; }
module.exports={checkKyc};
