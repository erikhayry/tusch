Feature: Removing and restoring a panel image

  @REQ-176-2
  Scenario: Focus moves to "Draw" after removing a panel image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I remove the image of panel 1
    Then focus is on "Draw", and pressing Enter there makes a new image

  @REQ-176-1
  Scenario: Focus moves to "Redraw" after restoring a panel image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1, replace its image and restore the previous image
    Then the first image is back and focus is on "Redraw"

  @REQ-049
  Scenario: Restoring a panel image drops the crops of the replaced image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1, replace its image and restore the previous image
    Then panel 1's crops are the first image's again, the replaced image's crop files are deleted, and every line shows a head

  @REQ-162-1
  Scenario: Dialogue heads show the crop from the current panel image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1 and replace its image
    Then every head next to a line is a crop from the new image
