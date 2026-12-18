Feature: Reading a comic

  @REQ-417-6
  Scenario: The downloaded file shows a portrait-only panel like the viewer
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait only"
    And I created the first panel's image
    When I download the comic and open the file on a landscape screen
    Then the first panel is phone-shaped, nearly as tall as the screen and centred

  @REQ-459-6
  Scenario: The downloaded file shows a portrait-only cover like the viewer
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I download the comic and open the file on a landscape screen
    Then the cover is phone-shaped, nearly as tall as the screen and centred

  @REQ-482-2
  Scenario: The downloaded file gives captions and speech bubbles the style's look
    Given I made a comic with 1 panel in the "Noir" style from the article "https://example.com/article"
    When I download the comic and open the file on a landscape screen
    Then its captions are dark boxes with light text and no border
    And its speech bubbles are white square boxes with a thin border
