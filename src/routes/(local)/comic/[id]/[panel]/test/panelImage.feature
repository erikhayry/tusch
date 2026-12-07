Feature: Panel images

  @REQ-411-1
  Scenario: Removing a panel image removes its character images
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I remove the image of panel 1
    Then panel 2 no longer offers any character from panel 1 as a reference image
    And the characters on the comic page no longer show images from panel 1
    And those character images are no longer saved in this browser

  @REQ-411-2
  Scenario: Character images kept from a replaced image go too
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    And I generated a new image for panel 1
    When I remove the image of panel 1
    Then panel 2 no longer offers any character from panel 1 as a reference image
    And no character images from either image of panel 1 are saved in this browser

  @REQ-411-3
  Scenario: Character images from other panels stay
    Given I made a comic from the article "https://example.com/article"
    And I generated images for panels 1 and 2
    When I remove the image of panel 1
    Then panel 3 still offers the characters from panel 2 as reference images
    And the characters on the comic page still show their images from panel 2
    And the characters themselves are still in the comic

  @REQ-411-4
  Scenario: The character images stay removed after a reload
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    And I removed the image of panel 1
    When I reload the page
    Then panel 2 no longer offers any character from panel 1 as a reference image
