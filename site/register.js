// The register of the demo on the landing page. Nothing in it is stored: the demo only shows the banner and the policy.
const visit = {en: 'Tells one visitor from another.', 'sr-Latn': 'Razlikuje jednog posetioca od drugog.', 'sr-Cyrl': 'Разликује једног посетиоца од другог.'};
export const demoRegister = ({name, years, ads}) => ({
  site: {name, controller: `${name} Ltd`, contact: 'privacy@example.com', policyUrl: {en: '/cookies/', 'sr-Latn': '/cookies/', 'sr-Cyrl': '/cookies/'}, privacyUrl: {en: '/privacy/', 'sr-Latn': '/privacy/', 'sr-Cyrl': '/privacy/'}},
  languages: ['en', 'sr-Latn', 'sr-Cyrl'],
  revision: 1,
  categories: [
    {id: 'necessary', required: true},
    {id: 'analytics', consentMode: ['analytics_storage']},
    ...(ads ? [{id: 'marketing', consentMode: ['ad_storage', 'ad_user_data', 'ad_personalization'], gpc: true}] : []),
  ],
  services: [
    {id: 'analytics', name: 'Google Analytics', provider: 'Google', category: 'analytics', policyUrl: 'https://policies.google.com/privacy', hosts: ['*.google-analytics.com'],
      purpose: {en: 'Counts visits.', 'sr-Latn': 'Broji posete.', 'sr-Cyrl': 'Броји посете.'},
      stores: [{name: '_ga', type: 'cookie', lasts: years === 0 ? {days: 30} : {years}, purpose: visit}]},
    ...(ads ? [{id: 'pixel', name: 'Meta Pixel', provider: 'Meta', category: 'marketing', policyUrl: 'https://www.facebook.com/privacy/policy', hosts: ['connect.facebook.net'],
      purpose: {en: 'Shows which ads lead to a visit.', 'sr-Latn': 'Pokazuje koji oglasi dovode posetu.', 'sr-Cyrl': 'Показује који огласи доводе посету.'},
      stores: [{name: '_fbp', type: 'cookie', lasts: {days: 90}, purpose: visit}]}] : []),
  ],
});
