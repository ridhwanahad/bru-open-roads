# Bandar architecture study

These are original, stylised exterior models. Road geometry, building outlines and landmark positions come from the existing OpenStreetMap extract. The game uses the original map credits and data licence. No third-party photographs or textures ship with this update.

![Bandar shops, the Royal Regalia Museum, Omar Ali Saifuddien Mosque and stilt buildings](bandar-architecture.jpg)

These four fixed camera views were captured in Chromium with the game renderer using tests/street-views.cjs. The car and controls are hidden for the architectural review.

## References consulted

- [Omar Ali Saifuddien Mosque with the ceremonial ship](https://commons.wikimedia.org/wiki/File:Sultan_Omar_Ali_Saifuddin_Mosque_with_the_ceremonial_ship.jpg), Abdullah Geelah, CC BY-SA 3.0. [Photo viewed in the public Living World Atlas collection](https://github.com/adityavkk/living-world-atlas/blob/d4d50eecfde3f2e1d35da46061cf2259831827ce/assets/photos/bn.jpg). The pale tiers, dark slit windows and repeated arches informed the upper galleries and minaret detailing.
- [Bandar street view](https://github.com/ahzawaldaniman-hub/CS4127_LCB6709/blob/d86126f5af44f973fec803df692ee45e05983dba/images/experiences/bandar%20seri%20begawan.jpg). The commercial fronts use repeated vertical bays, long window bands and recessed-looking ground-floor glass beneath projecting shades.
- [Royal Regalia Museum exterior](https://github.com/alyaalatif18-gif/CS4127_LCB6846/blob/e03ed2bd1fca1d68127df1c7064a95b00954b778/Royal%20Regalia.jpg). The rotunda pairs a red scalloped band with gold lattice lines over the pale dome. Window grids and horizontal mouldings continue around the wings.
- [Kampong Ayer street-level reference](https://github.com/danialroslan27-rgb/CS4127_6446/blob/b9c4d8f3c436f24a4dbdba856311eef58a4cc527/images/Kampong%20ayer3.jpeg) and [roofscape](https://github.com/danialroslan27-rgb/CS4127_6446/blob/b9c4d8f3c436f24a4dbdba856311eef58a4cc527/images/Kampong-ayer4.jpeg). Painted timber, railings and pitched roof forms informed the residential variations.

## Limits and checks

The travel photos are visual references, not surveys. Shop identities, storeys, colours and decorative details are estimates. The map importer groups most non-residential footprints as commercial. This update does not assert individual business names or add new destinations. Water-centred buildings without a landmark tag use stilt architecture regardless of the generic map category. Only eligible four-sided houses and stilt buildings get hip ridges. Complex roofs retain the previous fallback. The decorative canopy and porch geometry does not change collision footprints.

Run TypeScript and the Node tests, then run tests/map.cjs against the preview on port 4174. In a browser check the lagoon, Jalan Sultan, museum, Waterfront and river homes in daylight and rain. Check that the covered walks leave the carriageway open.
