Feature: Upload my own image

  @REQ-584-9
  Scenario: The reader shows uploaded images
    Given I made a comic from the article "https://example.com/article"
    And I uploaded a PNG image as the cover and as panel 1's image
    When I read the comic
    Then the cover and panel 1 show my images
