Feature: Comics saved by v1

  v2 is released once, when it is complete. Test users have comics v1 saved in their
  browsers, on the same origin, and those must open in v2 (docs/v2/ux-proposal.md,
  "Saved comics from v1").

  @REQ-663-1
  Scenario: A comic saved by v1 opens, reads and exports in the release build
    Given my browser stores the comic "Everything v1 saved" as v1 saved it, with its image files
    When I open it from my library
    Then its comic page shows its title, its cover and its 3 panels
    When I read it in the viewer
    Then the viewer shows its cover and the 2 panels on its pages, each image loaded
    When I export its data from the comic page
    Then every image in it, cover, panels and character crops, is embedded as a data URL
