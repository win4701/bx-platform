'use strict';
async function checkAml(payment, context={}) { void payment; return context.amlCleared===true?{approved:true}:{approved:false,reason:'AML screening clearance not supplied'}; }
module.exports={checkAml};
