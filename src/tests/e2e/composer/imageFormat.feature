Feature: Creating a comic

  @REQ-416-1
  Scenario: The composer asks for the image format, preset to "Portrait only"
    When I open the "Create New Comic" page and open "More options"
    Then it has an "Image format" choice with "Portrait and landscape", "Portrait only" and "Landscape only"
    And "Portrait only" is chosen
    And "Portrait and landscape" says it makes two images per panel, so it takes twice as long and costs twice as much

  @REQ-006
  Scenario: A new comic is "Portrait only" and gets only a portrait cover
    When I make a comic from the article "https://example.com/article" without changing the image format
    Then its Comic details show the image format "Portrait only"
    And its cover has a portrait image and no landscape image

  @REQ-416-2
  Scenario Outline: A new comic gets the image format I chose and a cover to match
    When I make a comic from the article "https://example.com/article" with the image format "<format>"
    Then its Comic details show the image format "<format>"
    And its cover has <cover>

    Examples:
      | format                 | cover                                 |
      | Portrait and landscape | a portrait and a landscape image      |
      | Landscape only         | a landscape image and no portrait one |

  @REQ-416-3
  Scenario: Comics saved before image formats keep "Portrait and landscape"
    Given my browser stores a comic saved before comics had an image format
    When I open it
    Then its Comic details show the image format "Portrait and landscape"
