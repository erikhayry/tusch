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
    And I set its image format to "Portrait and landscape"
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

  @REQ-459-1
  Scenario: A portrait-only cover looks like a phone screen on a landscape screen
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I read the comic on a landscape screen
    Then the cover is phone-shaped, nearly as tall as the screen and centred

  @REQ-459-2
  Scenario: A cover with a landscape image fills the width of a landscape screen
    Given I made a comic from the article "https://example.com/article"
    And its cover has a portrait and a landscape variant
    When I read the comic on a landscape screen
    Then the cover is as wide as the reader and nearly as tall as the screen
    And the top of the first panel is below it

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
    And I set its image format to "Portrait and landscape"
    And I removed its cover
    When I read the comic on a landscape screen
    Then the cover's empty frame is as wide as the reader and nearly as tall as the screen

  @REQ-482-1
  Scenario Outline: A comic's style gives its captions and speech bubbles their look
    Given I made a comic with 1 panel in the "<style>" style from the article "https://example.com/article"
    When I read the comic on a landscape screen
    Then its captions are <captions>
    And its speech bubbles are <bubbles>

    Examples:
      | style                 | captions                                         | bubbles                                           |
      | Classic Marvel        | yellow square boxes with a thick border          | white rounded boxes, thick border, italic         |
      | Anime                 | white square boxes with a thin border            | white ovals with a thin border                    |
      | Franco-Belgian        | yellow square boxes with a thin border           | white rounded boxes with a thin border            |
      | Manga                 | white square boxes with a thin border            | white ovals with a thick border                   |
      | Noir                  | dark boxes with light text and no border         | white square boxes with a thin border             |
      | Newspaper strip       | white square boxes, thin border, capital letters | white rounded boxes, thin border, capital letters |
      | Watercolour storybook | cream rounded boxes with no border               | white rounded boxes with a thin border            |
      | Webtoon               | cyan rounded boxes with no border                | white ovals with no border                        |
      | Pop art               | yellow square boxes, thick border, bold capitals | white ovals, thick border, bold capitals          |
      | Ukiyo-e               | cream square boxes with a thick border           | white square boxes with a thick border            |
      | Pencil sketch         | white rounded boxes with a thin border          | white ovals with a thin border                    |
      | Linocut               | dark boxes with light text, no border, capital letters | white square boxes, thick border, bold     |
      | Engraving             | white square boxes, thin border, italic         | white rounded boxes, thin border, italic          |
      | Pixel art             | cyan square boxes, thick border, capital letters | white square boxes with a thick border           |
      | Art nouveau           | cream rounded boxes, thin border, italic        | white ovals, thin border, italic                  |
      | Risograph             | yellow square boxes, no border, bold capitals   | white rounded boxes with no border                |
      | Crayon drawing        | yellow rounded boxes with a thick border        | white ovals with a thick border                   |
      | Graffiti              | cyan rounded boxes, thick border, bold capitals | white ovals, thick border, bold capitals          |
      | Stained glass         | cream square boxes, thick border, bold          | white rounded boxes with a thick border           |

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
