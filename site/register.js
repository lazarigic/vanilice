// The register of the demo on the landing page. Nothing in it is stored: the demo only shows the banner and the policy.
const languages = ['en', 'bg', 'de', 'es', 'fr', 'it', 'sr-Latn', 'sr-Cyrl'];
const each = (...texts) => Object.fromEntries(languages.map((language, index) => [language, texts[index] ?? texts[0]]));
const visit = each('Tells one visitor from another.', 'Различава един посетител от друг.', 'Unterscheidet Besucher voneinander.', 'Distingue a un visitante de otro.', 'Distingue un visiteur d’un autre.', 'Distingue un visitatore da un altro.',
  'Razlikuje jednog posetioca od drugog.', 'Разликује једног посетиоца од другог.');
const counts = each('Counts visits.', 'Брои посещенията.', 'Zählt Besuche.', 'Cuenta las visitas.', 'Compte les visites.', 'Conta le visite.', 'Broji posete.', 'Броји посете.');
const shows = each('Shows which ads lead to a visit.', 'Показва кои реклами водят до посещение.', 'Zeigt, welche Anzeigen zu einem Besuch führen.', 'Muestra qué anuncios llevan a una visita.', 'Montre quelles publicités amènent une visite.',
  'Mostra quali annunci portano a una visita.', 'Pokazuje koji oglasi dovode posetu.', 'Показује који огласи доводе посету.');
export const demoRegister = ({name, years, ads}) => ({
  site: {name, controller: `${name} Ltd`, contact: 'privacy@example.com', policyUrl: each('/cookies/'), privacyUrl: each('/privacy/')},
  languages,
  revision: 1,
  categories: [
    {id: 'necessary', required: true},
    {id: 'analytics', consentMode: ['analytics_storage']},
    ...(ads ? [{id: 'marketing', consentMode: ['ad_storage', 'ad_user_data', 'ad_personalization'], gpc: true}] : []),
  ],
  services: [
    {id: 'analytics', name: 'Google Analytics', provider: 'Google', category: 'analytics', policyUrl: 'https://policies.google.com/privacy', hosts: ['*.google-analytics.com'], purpose: counts,
      stores: [{name: '_ga', type: 'cookie', lasts: years === 0 ? {days: 30} : {years}, purpose: visit}]},
    ...(ads ? [{id: 'pixel', name: 'Meta Pixel', provider: 'Meta', category: 'marketing', policyUrl: 'https://www.facebook.com/privacy/policy', hosts: ['connect.facebook.net'], purpose: shows,
      stores: [{name: '_fbp', type: 'cookie', lasts: {days: 90}, purpose: visit}]}] : []),
  ],
});
