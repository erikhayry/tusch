Feature: When this browser can't save

  @REQ-1077-1
  Scenario Outline: A change that can't be saved says so and leaves the comic as it was
    Given I made a Pages comic from the article "https://example.com/article"
    And this browser can't save any more
    When I <change>
    Then I see "<message>"
    And after a reload the comic is as it was

    Examples:
      | change                                                    | message                                                                                    |
      | change panel 1's first caption to "NEW CAPTION"           | Your change couldn't be saved in this browser. Try again.                                  |
      | change "Title" in Cover and settings to "The Lost Map"    | The title couldn't be saved in this browser. Try again.                                    |
      | write "Erik" as its writer in Cover and settings          | The writer couldn't be saved in this browser. Try again.                                   |
      | choose the "Noir" look for captions in Cover and settings | The looks couldn't be saved in this browser. Check that it allows storage, then try again. |
      | choose "Panels" as its format in Cover and settings       | The format couldn't be saved in this browser. Try again.                                   |
      | set page 1's layout to "2 side by side"                   | The layout wasn't saved. Try again.                                                        |
      | drag panel 2 on the canvas onto panel 1                   | Couldn't change the pages. Reload the page and try again.                                  |
      | delete panel 1 and confirm                                | The panel couldn't be deleted in this browser. Try again.                                  |

  @REQ-1077-5
  Scenario: My own picture that can't be saved leaves the panel's image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    And this browser can't save any more
    When I upload my own picture for panel 1
    Then I see "Your image couldn't be saved in this browser. Free up some space and try again."
    And panel 1 still has its generated image, and no image file is left behind
