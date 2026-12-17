Feature: Attach a photo to a panel image

  @REQ-354-4
  Scenario: A photo is sent with the current image and a character
    Given I made a comic from the article "https://example.com/article"
    And its first and second panels have an image
    When I open panel 2
    And I include the current image
    And I pick a character from the other panel
    And I attach a PNG photo
    And I generate a new image
    Then the request has the photo, the current image and the character
