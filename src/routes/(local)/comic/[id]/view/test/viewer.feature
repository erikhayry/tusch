Feature: Reading a comic

  @REQ-417-1
  Scenario: A portrait-only panel looks like a phone screen on a landscape screen
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait only"
    And I created the first panel's image
    When I read the comic on a landscape screen
    Then the first panel is phone-shaped, nearly as tall as the screen and centred

  @REQ-417-2
  Scenario: A panel whose landscape image failed looks like a phone screen
    Given I made a comic from the article "https://example.com/article"
    And I created the first panel's image, but only the portrait image was made
    When I read the comic on a landscape screen
    Then the first panel is phone-shaped, nearly as tall as the screen and centred

  @REQ-417-3
  Scenario: A panel without an image in a portrait-only comic looks like a phone screen
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait only"
    When I read the comic on a landscape screen
    Then the first panel's empty frame is phone-shaped, nearly as tall as the screen and centred

  @REQ-283-4
  Scenario: A panel with a landscape image fills the width of a landscape screen
    Given I made a comic from the article "https://example.com/article"
    And I created the first panel's image
    When I read the comic on a landscape screen
    Then the first panel is as wide as the reader and nearly as tall as the screen
    And the top of the next panel shows below it

  @REQ-417-5
  Scenario: A portrait-only panel fills the width of a phone screen
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait only"
    And I created the first panel's image
    When I read the comic on a phone
    Then the first panel is as wide as the reader and nearly as tall as the screen

  @REQ-417-6
  Scenario: The downloaded file shows a portrait-only panel like the viewer
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait only"
    And I created the first panel's image
    When I download the comic and open the file on a landscape screen
    Then the first panel is phone-shaped, nearly as tall as the screen and centred

  @REQ-459-1
  Scenario: A portrait-only cover looks like a phone screen on a landscape screen
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I read the comic on a landscape screen
    Then the cover is phone-shaped, nearly as tall as the screen and centred

  @REQ-459-2
  Scenario: A cover with a landscape image fills the width of a landscape screen
    Given I made a comic from the article "https://example.com/article"
    When I read the comic on a landscape screen
    Then the cover is as wide as the reader and nearly as tall as the screen
    And the top of the first panel shows below it

  @REQ-459-3
  Scenario: A portrait-only cover fills the width of a phone screen
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I read the comic on a phone
    Then the cover is as wide as the reader and nearly as tall as the screen

  @REQ-459-4
  Scenario: A portrait-only comic without a cover shows a phone-shaped frame on a landscape screen
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait only"
    And I removed its cover
    When I read the comic on a landscape screen
    Then the cover's empty frame is phone-shaped, nearly as tall as the screen and centred

  @REQ-459-5
  Scenario: A comic without a cover shows a frame as wide as a landscape screen
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I read the comic on a landscape screen
    Then the cover's empty frame is as wide as the reader and nearly as tall as the screen

  @REQ-459-6
  Scenario: The downloaded file shows a portrait-only cover like the viewer
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I download the comic and open the file on a landscape screen
    Then the cover is phone-shaped, nearly as tall as the screen and centred
