export const both = (en, sr) => ({en, 'sr-Latn': sr});

export function fixture(change = {}) {
  return {
    site: {name: 'Test shop', controller: 'Test Ltd, Street 1', contact: 'privacy@example.com', policyUrl: both('/cookies/', '/sr/kolacici/'), privacyUrl: both('/privacy/', '/sr/privatnost/')},
    languages: ['en', 'sr-Latn'],
    revision: 1,
    retired: ['_old_*'],
    categories: [
      {id: 'necessary', required: true},
      {id: 'analytics', consentMode: ['analytics_storage']},
      {id: 'marketing', consentMode: ['ad_storage', 'ad_user_data', 'ad_personalization'], gpc: true},
    ],
    services: [
      {id: 'shop', name: 'Shop', provider: 'Test Ltd', category: 'necessary', purpose: both('Runs the shop.', 'Vodi prodavnicu.'),
        stores: [{name: 'cart', type: 'localStorage', lasts: 'until-cleared', purpose: both('Keeps the cart.', 'Čuva korpu.')}]},
      {id: 'stats', name: 'Stats', provider: 'Counter Inc', category: 'analytics', hosts: ['www.googletagmanager.com'], purpose: both('Counts visits.', 'Broji posete.'),
        stores: [
          {name: '_ga', lasts: {years: 2}, purpose: both('Tells visitors apart.', 'Razlikuje posetioce.')},
          {name: '_ga_*', lasts: {years: 2}, purpose: both('Keeps a visit together.', 'Spaja posetu.')},
          {name: 'source', type: 'localStorage', lasts: {days: 30}, purpose: both('Where you came from.', 'Odakle dolazite.')},
          {name: 'step', type: 'sessionStorage', lasts: 'session', purpose: both('The last step.', 'Poslednji korak.')},
        ]},
      {id: 'ads', name: 'Ads', provider: 'Ad Inc', category: 'marketing', purpose: both('Measures ads.', 'Meri oglase.'),
        stores: [{name: '_fbp', lasts: {days: 90}, purpose: both('Links a visit to an ad.', 'Povezuje posetu sa oglasom.')}]},
    ],
    ...change,
  };
}
