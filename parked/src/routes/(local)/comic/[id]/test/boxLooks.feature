Feature: The look of captions and speech bubbles

  @REQ-498-6
  Scenario: The downloaded file follows the chosen looks
    Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
    When I choose the "Noir" look for captions in Comic settings and save it
    And I download the comic and open the file on a landscape screen
    Then its captions are dark boxes with light text and no border
    And its speech bubbles are white ovals with a thick border

  @REQ-540-5
  Scenario: The title box and the downloaded file use my own colour
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "#FFB3C6" in Comic settings and save it
    And I download the comic and open the file on a landscape screen
    Then its captions are "#FFB3C6" square boxes with black text and a thick border
    And the title is a black box with "#FFB3C6" text
