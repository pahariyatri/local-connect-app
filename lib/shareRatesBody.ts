/** Body of PATCH /partnership/:id/share-rates. Turning sharing ON must carry the explicit agreement flag. */
export const shareRatesBody = (share: boolean, agreed: boolean) => (share ? { share, agreeToB2bTerms: agreed } : { share });
