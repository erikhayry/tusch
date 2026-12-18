Feature: Installed app

  @REQ-479-6
  Scenario: Nothing hides under the notch
    Given I installed Tusch on a phone with a notch
    When I open my library, a comic, a panel and the reader, upright and on its side
    Then the header, the page and the reader's controls stay clear of the notch and the rounded corners
    And the page background still fills the screen behind them

  @REQ-93-1
  Scenario Outline: The app has a web app manifest and icons
    When I look at <page>
    Then it links a web app manifest and a theme colour
    And the manifest names the app "Tusch", opens standalone at "/", and its 192 px, 512 px, maskable and SVG icons are images

    Examples:
      | page           |
      | a comic's page |

  @REQ-93-2
  Scenario Outline: The app opens offline after one online visit
    Given I made a comic with images and visited Tusch once with its service worker
    When I go offline and open <page>
    Then <shows>

    Examples:
      | page            | shows                          |
      | my library      | its card shows                 |
      | its comic page  | its title shows                |
      | its first panel | its image shows                |
      | its viewer      | its title and an image show    |

  @REQ-93-3
  Scenario Outline: The service worker leaves other requests to the network
    Given I made a comic with images and visited its first panel with the service worker
    When <request>
    Then <answer>

    Examples:
      | request                                                                                         | answer                                                    |
      | the network answers Settings with a page "mocked settings" and I go to Settings                  | I see "mocked settings"                                   |
