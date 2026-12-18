Feature: Exporting a comic's data from the comic page

  @REQ-374-1
  Scenario: A comic with no panels can get its first panel from the comic page
    Given I made a comic from the article "https://example.com/article"
    And I deleted all its panels
    Then the Pages card says "No panels yet." with an "Add panel" button, and no pages
    When I press "Add panel" on the comic page and add it with the instruction "The cat steals the map"
    Then the new panel shows on page 1 in the Pages card, and "No panels yet." and its button are gone, also after a reload
