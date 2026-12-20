Feature: Corner radius for captions and speech bubbles

  @REQ-786-1
  Scenario Outline: A new comic shows its look's own corners
    Given I made a comic with 1 panel in the "<style>" style from the article "https://example.com/article"
    When I open its Comic details
    Then the <boxes> corner radius shows <radius> px, from the look

    Examples:
      | style          | boxes         | radius |
      | Classic Marvel | caption       | 0      |
      | Franco-Belgian | speech bubble | 12     |
      | Anime          | speech bubble | 24     |

  @REQ-786-2
  Scenario Outline: I give the <boxes> my own corner radius
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I set the <boxes> corner radius to 8 px in Comic details and save it
    And I read the comic on a landscape screen
    Then its <boxes> have 8 px corners

    Examples:
      | boxes          |
      | captions       |
      | speech bubbles |

  @REQ-786-3
  Scenario: My corner radius is kept after a reload
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I set the caption corner radius to 8 px in Comic details and save it
    And I reload the page
    Then Comic details show the caption corner radius as 8 px, set by me

  @REQ-786-4
  Scenario: My corner radius stays when I choose another look
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    And I set the caption corner radius to 8 px
    When I choose the "Noir" look for captions in Comic details and save it
    And I read the comic on a landscape screen
    Then its captions are dark boxes with light text, no border and 8 px corners

  @REQ-786-5
  Scenario: I go back to the look's own corners
    Given I made a comic with 1 panel in the "Anime" style from the article "https://example.com/article"
    And I set the speech bubble corner radius to 4 px
    When I choose "Use the look's corners" for speech bubbles in Comic details and save it
    And I read the comic on a landscape screen
    Then its speech bubbles are white ovals with a thin border

  @REQ-786-6
  Scenario: The title box and the downloaded file use my corner radius
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I set the caption corner radius to 8 px in Comic details and save it
    And I download the comic and open the file on a landscape screen
    Then its captions and its title box have 8 px corners

  @REQ-786-7
  Scenario: Printing uses my corner radius
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I set the caption corner radius to 8 px in Comic details and save it
    And I print the viewer
    Then its printed captions have 8 px corners

  @REQ-786-8
  Scenario: An exported comic keeps my corner radius
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    And I set the caption corner radius to 8 px and exported its data
    When I import that file in another browser and read the comic
    Then its captions have 8 px corners
