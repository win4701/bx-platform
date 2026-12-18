'use strict';
// Signature verification is delegated to a configured cryptographic provider.
// Never substitute this boundary with an unsigned boolean supplied by a client.
class SignatureVerifier {
  constructor(verify) { this.verifyFn=verify; }
  async verify(data, signature, keyId) {
    if(typeof this.verifyFn!=='function') throw new Error('Cryptographic verification provider is not configured');
    return this.verifyFn({data,signature,keyId});
  }
}
module.exports={SignatureVerifier};
