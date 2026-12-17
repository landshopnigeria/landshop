// Plain-words reasons for the codes written by packages/shared/identity-check.ts and the
// matching database rules (landshop_internal.landshop_identity_assess).
export const flagLabels:Record<string,string>={
 name_length:'Name too short or too long',name_characters:'Name has numbers or symbols',name_placeholder:'Placeholder name (test, fake, John Doe…)',
 name_single:'Only one name given',name_short:'Name parts too short',name_repeated_letters:'Same letter repeated in the name',
 name_no_vowels:'Name has no vowels (keyboard typing)',name_pattern:'Repeating pattern such as “dadada”',name_keyboard:'Keyboard run such as “asdf”',
 name_consonants:'Long run of consonants',name_low_variety:'Very few different letters',name_part_long:'One name part unusually long',
 name_company:'Company or team name, not a person',name_same_parts:'First name and surname are the same',name_many_parts:'Unusually many name parts',
 email_syntax:'Invalid email address',email_typo:'Mistyped email domain (e.g. gmial.com)',email_disposable:'Throwaway or test inbox',
 email_placeholder:'Placeholder mailbox (test@, noreply@…)',email_pattern:'Repeating pattern in the email',email_gibberish:'Mailbox name looks randomly typed',
 email_no_mailbox:'Email domain cannot receive mail',email_unconfirmed_domain:'Email domain could not be confirmed',email_shared_mailbox:'Shared company mailbox',
 email_unverified:'Email not confirmed with a code',
 phone_missing:'No phone number',phone_characters:'Letters in the phone number',phone_prefix:'Not a Nigerian mobile prefix',phone_length:'Wrong number of digits',
 phone_format:'Phone number format not recognised',phone_fake:'Fake-looking number (0000000, 1234567…)',phone_landline:'Landline number',
 phone_international:'International number',phone_unverified:'Phone not confirmed with a code',
 message_gibberish:'Message is random typing',message_partly_gibberish:'Part of the message is random typing'
};
export const flagText=(code:string)=>flagLabels[code]||code.replaceAll('_',' ');
