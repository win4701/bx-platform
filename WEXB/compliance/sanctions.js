'use strict';
async function checkSanctions(payment, context={}) { void payment; return context.sanctionsCleared===true?{approved:true}:{approved:false,reason:'Sanctions screening clearance not supplied'}; }
module.exports={checkSanctions};
